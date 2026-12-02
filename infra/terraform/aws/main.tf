# =============================================================================
# ERP Bancario Integral — Infraestructura Cloud (AWS) como código.
# Arquitectura de referencia: VPC multi-AZ, EKS para microservicios, Aurora
# PostgreSQL (Core Banking), ElastiCache, MSK (bus de eventos), S3 Data Lake,
# WAF, ECR, AWS Backup y observabilidad con CloudWatch.
# Uso: terraform init && terraform plan -var-file=prod.tfvars
# =============================================================================

terraform {
  required_version = ">= 1.6"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 5.70" }
  }
  backend "s3" {
    bucket         = "erp-bancario-tfstate"
    key            = "aws/terraform.tfstate"
    region         = "us-east-1"
    dynamodb_table = "erp-bancario-tflock"
    encrypt        = true
  }
}

provider "aws" {
  region = var.region
  default_tags {
    tags = {
      Project     = "erp-bancario"
      Environment = var.environment
      ManagedBy   = "terraform"
    }
  }
}

locals {
  name = "erp-bancario-${var.environment}"
  azs  = ["${var.region}a", "${var.region}b", "${var.region}c"]
}

# ----------------------------------------------------------------------------
# Cloud Network: VPC segmentada (pública / aplicaciones / datos) en 3 AZ
# ----------------------------------------------------------------------------
module "vpc" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "~> 5.13"

  name             = local.name
  cidr             = var.vpc_cidr
  azs              = local.azs
  public_subnets   = ["10.20.0.0/22", "10.20.4.0/22", "10.20.8.0/22"]
  private_subnets  = ["10.20.32.0/19", "10.20.64.0/19", "10.20.96.0/19"]
  database_subnets = ["10.20.160.0/22", "10.20.164.0/22", "10.20.168.0/22"]

  enable_nat_gateway     = true
  one_nat_gateway_per_az = true
  enable_dns_hostnames   = true

  enable_flow_log                      = true
  create_flow_log_cloudwatch_log_group = true
  create_flow_log_cloudwatch_iam_role  = true

  public_subnet_tags  = { "kubernetes.io/role/elb" = 1 }
  private_subnet_tags = { "kubernetes.io/role/internal-elb" = 1 }
}

# Conectividad privada con oficinas de las 5 ciudades (VPN site-to-site)
resource "aws_vpn_gateway" "oficinas" {
  vpc_id = module.vpc.vpc_id
  tags   = { Name = "${local.name}-vgw" }
}

resource "aws_customer_gateway" "oficina" {
  for_each   = var.oficinas
  bgp_asn    = 65000
  ip_address = each.value
  type       = "ipsec.1"
  tags       = { Name = "cgw-${each.key}" }
}

resource "aws_vpn_connection" "oficina" {
  for_each            = var.oficinas
  vpn_gateway_id      = aws_vpn_gateway.oficinas.id
  customer_gateway_id = aws_customer_gateway.oficina[each.key].id
  type                = "ipsec.1"
  static_routes_only  = true
}

# ----------------------------------------------------------------------------
# Aplicaciones: Amazon EKS (Kubernetes) para los microservicios
# ----------------------------------------------------------------------------
module "eks" {
  source  = "terraform-aws-modules/eks/aws"
  version = "~> 20.24"

  cluster_name                    = local.name
  cluster_version                 = "1.31"
  vpc_id                          = module.vpc.vpc_id
  subnet_ids                      = module.vpc.private_subnets
  cluster_endpoint_public_access  = false
  cluster_enabled_log_types       = ["api", "audit", "authenticator"]
  enable_irsa                     = true

  cluster_encryption_config = { resources = ["secrets"] }

  eks_managed_node_groups = {
    core = {
      instance_types = ["m6i.xlarge"]
      min_size       = 3
      max_size       = 12
      desired_size   = 3
    }
  }
}

resource "aws_ecr_repository" "servicio" {
  for_each             = toset(var.servicios)
  name                 = "erp-bancario/${each.value}"
  image_tag_mutability = "IMMUTABLE"
  image_scanning_configuration { scan_on_push = true }
  encryption_configuration { encryption_type = "KMS" }
}

# ----------------------------------------------------------------------------
# Bases de datos: Aurora PostgreSQL Multi-AZ (Core Banking) + ElastiCache
# ----------------------------------------------------------------------------
resource "aws_kms_key" "datos" {
  description         = "Cifrado de datos en reposo del ERP Bancario"
  enable_key_rotation = true
}

resource "aws_security_group" "datos" {
  name   = "${local.name}-datos"
  vpc_id = module.vpc.vpc_id
  ingress {
    description     = "Solo desde los nodos de EKS"
    from_port       = 5432
    to_port         = 6379
    protocol        = "tcp"
    security_groups = [module.eks.node_security_group_id]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_rds_cluster" "core" {
  cluster_identifier          = "${local.name}-core"
  engine                      = "aurora-postgresql"
  engine_version              = "16.4"
  database_name               = "corebanking"
  master_username             = "erp_admin"
  manage_master_user_password = true
  db_subnet_group_name        = module.vpc.database_subnet_group_name
  vpc_security_group_ids      = [aws_security_group.datos.id]
  storage_encrypted           = true
  kms_key_id                  = aws_kms_key.datos.arn
  backup_retention_period     = 35
  deletion_protection         = true
  copy_tags_to_snapshot       = true
  enabled_cloudwatch_logs_exports = ["postgresql"]
}

resource "aws_rds_cluster_instance" "core" {
  count                        = 3
  identifier                   = "${local.name}-core-${count.index}"
  cluster_identifier           = aws_rds_cluster.core.id
  instance_class               = "db.r6g.xlarge"
  engine                       = aws_rds_cluster.core.engine
  performance_insights_enabled = true
}

resource "aws_elasticache_subnet_group" "cache" {
  name       = "${local.name}-cache"
  subnet_ids = module.vpc.database_subnets
}

resource "aws_elasticache_replication_group" "cache" {
  replication_group_id       = "${local.name}-cache"
  description                = "Caché de sesiones y consultas de saldos"
  engine                     = "redis"
  node_type                  = "cache.r6g.large"
  num_cache_clusters         = 3
  automatic_failover_enabled = true
  multi_az_enabled           = true
  at_rest_encryption_enabled = true
  transit_encryption_enabled = true
  subnet_group_name          = aws_elasticache_subnet_group.cache.name
  security_group_ids         = [aws_security_group.datos.id]
}

# DynamoDB: expedientes digitales de clientes (NoSQL)
resource "aws_dynamodb_table" "expedientes" {
  name         = "${local.name}-expedientes"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "clienteId"
  range_key    = "documentoId"
  attribute {
    name = "clienteId"
    type = "S"
  }
  attribute {
    name = "documentoId"
    type = "S"
  }
  point_in_time_recovery { enabled = true }
  server_side_encryption {
    enabled     = true
    kms_key_arn = aws_kms_key.datos.arn
  }
}

# ----------------------------------------------------------------------------
# Integración: Amazon MSK (Kafka) como bus de eventos transaccionales
# ----------------------------------------------------------------------------
resource "aws_msk_cluster" "eventos" {
  cluster_name           = "${local.name}-eventos"
  kafka_version          = "3.6.0"
  number_of_broker_nodes = 3

  broker_node_group_info {
    instance_type   = "kafka.m5.large"
    client_subnets  = module.vpc.private_subnets
    security_groups = [aws_security_group.datos.id]
    storage_info {
      ebs_storage_info { volume_size = 500 }
    }
  }
  encryption_info {
    encryption_at_rest_kms_key_arn = aws_kms_key.datos.arn
    encryption_in_transit {
      client_broker = "TLS"
      in_cluster    = true
    }
  }
}

# ----------------------------------------------------------------------------
# Data Lake / BI: S3 (zonas raw-curated) + Glue + Athena; auditoría WORM
# ----------------------------------------------------------------------------
resource "aws_s3_bucket" "datalake" {
  bucket = "${local.name}-datalake"
}

resource "aws_s3_bucket_server_side_encryption_configuration" "datalake" {
  bucket = aws_s3_bucket.datalake.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm     = "aws:kms"
      kms_master_key_id = aws_kms_key.datos.arn
    }
  }
}

resource "aws_s3_bucket_public_access_block" "datalake" {
  bucket                  = aws_s3_bucket.datalake.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_glue_catalog_database" "analitica" {
  name = replace("${local.name}_analitica", "-", "_")
}

resource "aws_s3_bucket" "auditoria" {
  bucket              = "${local.name}-auditoria"
  object_lock_enabled = true
}

resource "aws_s3_bucket_object_lock_configuration" "auditoria" {
  bucket = aws_s3_bucket.auditoria.id
  rule {
    default_retention {
      mode  = "COMPLIANCE"
      years = 10
    }
  }
}

# ----------------------------------------------------------------------------
# Seguridad perimetral: AWS WAF (OWASP, rate limiting) + Shield
# ----------------------------------------------------------------------------
resource "aws_wafv2_web_acl" "perimetro" {
  name  = "${local.name}-waf"
  scope = "REGIONAL"

  default_action {
    allow {}
  }

  rule {
    name     = "aws-common-rules"
    priority = 1
    override_action {
      none {}
    }
    statement {
      managed_rule_group_statement {
        vendor_name = "AWS"
        name        = "AWSManagedRulesCommonRuleSet"
      }
    }
    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "common"
      sampled_requests_enabled   = true
    }
  }

  rule {
    name     = "rate-limit"
    priority = 2
    action {
      block {}
    }
    statement {
      rate_based_statement {
        limit              = 2000
        aggregate_key_type = "IP"
      }
    }
    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "rate-limit"
      sampled_requests_enabled   = true
    }
  }

  visibility_config {
    cloudwatch_metrics_enabled = true
    metric_name                = "erp-waf"
    sampled_requests_enabled   = true
  }
}

# ----------------------------------------------------------------------------
# Respaldo: AWS Backup (snapshots diarios, retención 35 días, copia cross-region)
# ----------------------------------------------------------------------------
resource "aws_backup_vault" "principal" {
  name        = "${local.name}-vault"
  kms_key_arn = aws_kms_key.datos.arn
}

resource "aws_backup_plan" "diario" {
  name = "${local.name}-diario"
  rule {
    rule_name         = "diario"
    target_vault_name = aws_backup_vault.principal.name
    schedule          = "cron(0 5 * * ? *)"
    lifecycle { delete_after = 35 }
    copy_action {
      destination_vault_arn = var.dr_backup_vault_arn
    }
  }
}

resource "aws_backup_selection" "datos" {
  name         = "datos-criticos"
  plan_id      = aws_backup_plan.diario.id
  iam_role_arn = var.backup_role_arn
  resources    = [aws_rds_cluster.core.arn, aws_dynamodb_table.expedientes.arn]
}

# ----------------------------------------------------------------------------
# Observabilidad: logs centralizados y alarmas
# ----------------------------------------------------------------------------
resource "aws_cloudwatch_log_group" "aplicaciones" {
  name              = "/erp-bancario/${var.environment}/aplicaciones"
  retention_in_days = 365
  kms_key_id        = aws_kms_key.datos.arn
}

resource "aws_cloudwatch_metric_alarm" "core_cpu" {
  alarm_name          = "${local.name}-aurora-cpu-alta"
  namespace           = "AWS/RDS"
  metric_name         = "CPUUtilization"
  dimensions          = { DBClusterIdentifier = aws_rds_cluster.core.cluster_identifier }
  statistic           = "Average"
  period              = 300
  evaluation_periods  = 3
  threshold           = 80
  comparison_operator = "GreaterThanThreshold"
}

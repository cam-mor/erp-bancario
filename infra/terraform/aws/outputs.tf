output "vpc_id" {
  value = module.vpc.vpc_id
}

output "eks_cluster_name" {
  value = module.eks.cluster_name
}

output "aurora_endpoint" {
  value = aws_rds_cluster.core.endpoint
}

output "msk_bootstrap_brokers_tls" {
  value = aws_msk_cluster.eventos.bootstrap_brokers_tls
}

output "waf_acl_arn" {
  value = aws_wafv2_web_acl.perimetro.arn
}

output "ecr_repositories" {
  value = { for k, r in aws_ecr_repository.servicio : k => r.repository_url }
}

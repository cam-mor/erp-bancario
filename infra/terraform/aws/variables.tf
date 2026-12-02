variable "region" {
  description = "Región AWS principal"
  type        = string
  default     = "us-east-1"
}

variable "environment" {
  description = "Ambiente (dev, qa, prod)"
  type        = string
  default     = "dev"
}

variable "vpc_cidr" {
  type    = string
  default = "10.20.0.0/16"
}

variable "servicios" {
  description = "Microservicios con repositorio ECR"
  type        = list(string)
  default     = ["event-broker", "clientes", "captacion", "colocacion", "riesgos", "contabilidad", "auditoria", "api-gateway", "web"]
}

variable "oficinas" {
  description = "IP pública del router de cada oficina (VPN site-to-site)"
  type        = map(string)
  default = {
    bogota       = "203.0.113.10"
    medellin     = "203.0.113.20"
    cali         = "203.0.113.30"
    barranquilla = "203.0.113.40"
    bucaramanga  = "203.0.113.50"
  }
}

variable "dr_backup_vault_arn" {
  description = "ARN del vault de AWS Backup en la región de recuperación ante desastres"
  type        = string
}

variable "backup_role_arn" {
  description = "Rol IAM usado por AWS Backup"
  type        = string
}

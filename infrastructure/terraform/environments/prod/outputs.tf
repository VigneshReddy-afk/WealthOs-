output "eks_cluster_name" {
  value = module.eks.cluster_name
}

output "eks_cluster_endpoint" {
  value = module.eks.cluster_endpoint
}

output "rds_endpoint" {
  value     = module.rds.db_instance_endpoint
  sensitive = true
}

output "rds_secret_arn" {
  value = module.rds.db_secret_arn
}

output "redis_primary_endpoint" {
  value     = module.elasticache.primary_endpoint
  sensitive = true
}

output "kafka_bootstrap_brokers" {
  value     = module.msk.bootstrap_brokers_sasl_iam
  sensitive = true
}

output "bootstrap_brokers_sasl_iam" {
  value = aws_msk_cluster.kafka.bootstrap_brokers_sasl_iam
}

output "zookeeper_connect_string" {
  value = aws_msk_cluster.kafka.zookeeper_connect_string
}

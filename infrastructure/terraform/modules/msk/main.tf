resource "aws_msk_cluster" "kafka" {
  cluster_name           = "wealthos-${var.environment}"
  kafka_version          = "3.5.1"
  number_of_broker_nodes = var.environment == "prod" ? 3 : 2

  broker_node_group_info {
    instance_type   = var.environment == "prod" ? "kafka.t3.small" : "kafka.t3.small"
    client_subnets  = slice(var.private_subnet_ids, 0, var.environment == "prod" ? 3 : 2)
    storage_info {
      ebs_storage_info {
        volume_size = 100
      }
    }
    security_groups = [aws_security_group.msk.id]
  }

  encryption_info {
    encryption_in_transit {
      client_broker = "TLS"
      in_cluster    = true
    }
  }

  client_authentication {
    sasl {
      iam = true
    }
  }

  configuration_info {
    arn      = aws_msk_configuration.this.arn
    revision = aws_msk_configuration.this.latest_revision
  }

  tags = {
    Environment = var.environment
    Project     = "wealthos"
    ManagedBy   = "terraform"
  }
}

resource "aws_msk_configuration" "this" {
  kafka_versions = ["3.5.1"]
  name           = "wealthos-${var.environment}"

  server_properties = <<EOF
auto.create.topics.enable=false
default.replication.factor=2
min.insync.replicas=1
num.io.threads=8
num.network.threads=5
num.partitions=3
num.replica.fetchers=2
socket.request.max.bytes=104857600
unclean.leader.election.enable=true
log.retention.hours=168
EOF
}

resource "aws_security_group" "msk" {
  name        = "wealthos-msk-${var.environment}"
  description = "MSK Kafka security group"
  vpc_id      = var.vpc_id

  ingress {
    from_port   = 9098
    to_port     = 9098
    protocol    = "tcp"
    cidr_blocks = ["10.0.0.0/16"]
  }

  ingress {
    from_port   = 2181
    to_port     = 2181
    protocol    = "tcp"
    cidr_blocks = ["10.0.0.0/16"]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Environment = var.environment
    Project     = "wealthos"
  }
}

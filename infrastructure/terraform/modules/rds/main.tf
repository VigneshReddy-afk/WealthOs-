resource "aws_db_subnet_group" "this" {
  name       = "wealthos-${var.environment}"
  subnet_ids = var.private_subnet_ids

  tags = {
    Name        = "wealthos-${var.environment}"
    Environment = var.environment
    Project     = "wealthos"
  }
}

resource "aws_security_group" "rds" {
  name        = "wealthos-rds-${var.environment}"
  description = "RDS PostgreSQL security group"
  vpc_id      = var.vpc_id

  ingress {
    from_port   = 5432
    to_port     = 5432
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

module "rds" {
  source  = "terraform-aws-modules/rds/aws"
  version = "~> 6.0"

  identifier = "wealthos-${var.environment}"
  engine         = "postgres"
  engine_version = "16.1"
  family         = "postgres16"

  instance_class        = var.environment == "prod" ? "db.t3.large" : "db.t3.small"
  allocated_storage     = 100
  max_allocated_storage = 500
  storage_encrypted     = true

  db_name  = "wealthos"
  username = "wealthos"
  manage_master_user_password = true

  multi_az               = var.environment == "prod"
  db_subnet_group_name   = aws_db_subnet_group.this.name
  vpc_security_group_ids = [aws_security_group.rds.id]

  backup_retention_period = var.environment == "prod" ? 7 : 1
  skip_final_snapshot     = var.environment != "prod"
  deletion_protection     = var.environment == "prod"

  performance_insights_enabled          = true
  performance_insights_retention_period = 7
  monitoring_interval                   = 60

  parameters = [
    { name = "log_min_duration_statement", value = "1000" },
    { name = "shared_preload_libraries",   value = "pg_stat_statements" },
  ]

  tags = {
    Environment = var.environment
    Project     = "wealthos"
    ManagedBy   = "terraform"
  }
}

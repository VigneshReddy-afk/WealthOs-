module "eks" {
  source  = "terraform-aws-modules/eks/aws"
  version = "~> 20.0"

  cluster_name    = "wealthos-${var.environment}"
  cluster_version = "1.29"

  vpc_id     = var.vpc_id
  subnet_ids = var.private_subnet_ids

  cluster_endpoint_public_access  = true
  cluster_endpoint_private_access = true

  cluster_addons = {
    coredns    = { most_recent = true }
    kube-proxy = { most_recent = true }
    vpc-cni    = { most_recent = true }
    aws-ebs-csi-driver = { most_recent = true }
  }

  eks_managed_node_groups = {
    general = {
      name           = "general-${var.environment}"
      instance_types = ["t3.medium"]
      min_size       = 2
      max_size       = 10
      desired_size   = 3

      labels = {
        workload = "general"
      }

      tags = {
        Environment = var.environment
        NodeGroup   = "general"
      }
    }

    compute = {
      name           = "compute-${var.environment}"
      instance_types = ["c5.xlarge"]
      min_size       = 0
      max_size       = 5
      desired_size   = 1

      labels = {
        workload = "compute"
      }

      taints = [{
        key    = "workload"
        value  = "compute"
        effect = "NO_SCHEDULE"
      }]

      tags = {
        Environment = var.environment
        NodeGroup   = "compute"
      }
    }
  }

  tags = {
    Environment = var.environment
    Project     = "wealthos"
    ManagedBy   = "terraform"
  }
}

# External Secrets Operator IAM role
resource "aws_iam_role" "external_secrets" {
  name = "wealthos-external-secrets-${var.environment}"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Principal = {
        Federated = module.eks.oidc_provider_arn
      }
      Action = "sts:AssumeRoleWithWebIdentity"
    }]
  })
}

resource "aws_iam_role_policy_attachment" "external_secrets_sm" {
  role       = aws_iam_role.external_secrets.name
  policy_arn = "arn:aws:iam::aws:policy/SecretsManagerReadWrite"
}

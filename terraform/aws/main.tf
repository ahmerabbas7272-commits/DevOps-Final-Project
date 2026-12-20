# Extra EC2 instances that join the cluster as worker nodes, and a fixed address for the main server.
# Run by the "susms-infrastructure" Jenkins job, which then joins them with Ansible.
# AWS access comes from the IAM role attached to the Jenkins server, so there are no keys to store.

terraform {
  required_version = ">= 1.9"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  # On the Jenkins server, outside the workspace. The path is given by the job.
  backend "local" {}
}

variable "region" {
  type    = string
  default = "us-east-1"
}

variable "control_instance_id" {
  type        = string
  description = "The existing server that runs Jenkins and the Kubernetes control plane."
}

variable "ssh_public_key" {
  type        = string
  description = "Jenkins uses the matching private key to configure the workers."
}

variable "worker_count" {
  type    = number
  default = 2

  validation {
    condition     = var.worker_count >= 0 && var.worker_count <= 2
    error_message = "Keep between 0 and 2 workers, to protect the AWS free plan credits."
  }
}

variable "worker_type" {
  type    = string
  default = "t3.small"
}

provider "aws" {
  region = var.region

  default_tags {
    tags = { Project = "susms", ManagedBy = "terraform" }
  }
}

data "aws_instance" "control" {
  instance_id = var.control_instance_id
}

data "aws_subnet" "control" {
  id = data.aws_instance.control.subnet_id
}

# Members of this group may talk to each other freely. Nothing is opened to the internet.
resource "aws_security_group" "cluster" {
  name        = "susms-cluster"
  description = "Traffic between the SUSMS cluster nodes"
  vpc_id      = data.aws_subnet.control.vpc_id
}

resource "aws_vpc_security_group_ingress_rule" "between_nodes" {
  security_group_id            = aws_security_group.cluster.id
  referenced_security_group_id = aws_security_group.cluster.id
  ip_protocol                  = "-1"
}

resource "aws_vpc_security_group_egress_rule" "out" {
  security_group_id = aws_security_group.cluster.id
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "-1"
}

# Adds the group to the existing server without changing the groups it already has.
resource "aws_network_interface_sg_attachment" "control" {
  security_group_id    = aws_security_group.cluster.id
  network_interface_id = data.aws_instance.control.network_interface_id
}

# Opens the tools that have their own login on their own ports, on the main server only.
# Prometheus (30090) is left out: it asks for a password only behind nginx, on port 80.
resource "aws_security_group" "web" {
  name        = "susms-web"
  description = "Direct access to the SUSMS tools by port"
  vpc_id      = data.aws_subnet.control.vpc_id
}

resource "aws_vpc_security_group_ingress_rule" "web" {
  for_each = { jenkins = 8080, application = 30080, grafana = 30300 }

  security_group_id = aws_security_group.web.id
  description       = each.key
  cidr_ipv4         = "0.0.0.0/0"
  from_port         = each.value
  to_port           = each.value
  ip_protocol       = "tcp"
}

resource "aws_network_interface_sg_attachment" "web" {
  security_group_id    = aws_security_group.web.id
  network_interface_id = data.aws_instance.control.network_interface_id
}

# A fixed public address for the main server. Without it, the address changes after every stop and start.
resource "aws_eip" "control" {
  domain = "vpc"
  tags   = { Name = "susms" }
}

resource "aws_eip_association" "control" {
  allocation_id = aws_eip.control.id
  instance_id   = data.aws_instance.control.id
}

resource "aws_key_pair" "workers" {
  key_name   = "susms-workers"
  public_key = var.ssh_public_key
}

resource "aws_instance" "worker" {
  count = var.worker_count

  ami                         = data.aws_instance.control.ami
  instance_type               = var.worker_type
  subnet_id                   = data.aws_instance.control.subnet_id
  key_name                    = aws_key_pair.workers.key_name
  vpc_security_group_ids      = [aws_security_group.cluster.id]
  associate_public_ip_address = true # only for outbound downloads: the group allows nothing in

  metadata_options {
    http_tokens = "required"
  }

  root_block_device {
    volume_size = 12
    volume_type = "gp3"
    encrypted   = true
  }

  tags = { Name = "susms-worker-${count.index + 1}" }

  # A newer image must not silently replace running workers.
  lifecycle {
    ignore_changes = [ami]
  }
}

output "public_ip" {
  value = aws_eip.control.public_ip
}

output "worker_ips" {
  value = aws_instance.worker[*].private_ip
}

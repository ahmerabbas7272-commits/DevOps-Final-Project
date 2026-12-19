# What the cluster must contain before anything can be deployed: namespaces and generated secrets.
# The Jenkins pipeline applies this on every run. No password is ever typed or stored in Git.

terraform {
  required_version = ">= 1.9"

  required_providers {
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = "~> 2.38"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.7"
    }
  }

  # The state lives in the cluster it describes, as a Secret.
  backend "kubernetes" {
    secret_suffix = "susms-platform"
    namespace     = "kube-system"
    config_path   = "~/.kube/config"
  }
}

provider "kubernetes" {
  config_path = "~/.kube/config"
}

# The login shared by the tools. Jenkins passes it in from its credentials.
variable "login_user" {
  type = string
}

variable "login_password" {
  type      = string
  sensitive = true
}

resource "kubernetes_namespace_v1" "this" {
  for_each = toset(["susms", "monitoring"])

  metadata {
    name = each.key
  }

  # Deleting a namespace deletes its data.
  lifecycle {
    prevent_destroy = true
  }
}

# Letters and numbers only: the database password becomes part of a connection URL.
resource "random_password" "this" {
  for_each = {
    mysql_app  = 32
    mysql_root = 32
    jwt        = 64
  }

  length  = each.value
  special = false
}

locals {
  database = "smart_university_db"
  user     = "susms_app"
}

resource "kubernetes_secret_v1" "database" {
  metadata {
    name      = "susms-database"
    namespace = kubernetes_namespace_v1.this["susms"].metadata[0].name
  }

  data = {
    MYSQL_DATABASE      = local.database
    MYSQL_USER          = local.user
    MYSQL_PASSWORD      = random_password.this["mysql_app"].result
    MYSQL_ROOT_PASSWORD = random_password.this["mysql_root"].result
  }
}

resource "kubernetes_secret_v1" "backend" {
  metadata {
    name      = "susms-backend"
    namespace = kubernetes_namespace_v1.this["susms"].metadata[0].name
  }

  data = {
    DATABASE_URL = "mysql://${local.user}:${random_password.this["mysql_app"].result}@mysql:3306/${local.database}"
    JWT_SECRET   = random_password.this["jwt"].result
  }
}

resource "kubernetes_secret_v1" "grafana" {
  metadata {
    name      = "grafana-login"
    namespace = kubernetes_namespace_v1.this["monitoring"].metadata[0].name
  }

  data = {
    GF_SECURITY_ADMIN_USER     = var.login_user
    GF_SECURITY_ADMIN_PASSWORD = var.login_password
  }
}

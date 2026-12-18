#!/bin/bash
# Turns a fresh Ubuntu server into the complete CI/CD platform. Run it once, as root:
#   curl -fsSL https://raw.githubusercontent.com/ahmerabbas7272-commits/DevOps-Final-Project/main/bootstrap.sh | sudo bash
# Everything after that happens in Jenkins. Running it again is safe.
set -euo pipefail

export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq git ansible >/dev/null

repo=/opt/susms
if [ -d "$repo/.git" ]; then
  git -C "$repo" fetch -q origin main
  git -C "$repo" reset -q --hard origin/main
else
  git clone -q https://github.com/ahmerabbas7272-commits/DevOps-Final-Project.git "$repo"
fi

cd "$repo/ansible"
exec ansible-playbook site.yml "$@"

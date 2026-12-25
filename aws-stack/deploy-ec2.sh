#!/usr/bin/env bash
set -euo pipefail

# One-command AWS EC2 (Ubuntu 24.04) bootstrap for THENITISHKR Newsroom Stack
sudo apt-get update -y
sudo apt-get install -y ca-certificates curl gnupg git

if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker "$USER"
fi

if [ ! -f .env ]; then
  cp .env.example .env
  echo "Created .env from .env.example — fill in your secrets in aws-stack/.env and re-run!"
  exit 1
fi

docker compose up -d --build
docker compose ps

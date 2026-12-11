#!/bin/sh
# One-time setup for a fresh Ubuntu 24.04 VM. Run with: sudo sh deploy/vm-setup.sh
set -e

echo "==> Installing Docker Engine and the compose plugin (Ubuntu packages)"
apt-get update
apt-get install -y docker.io docker-compose-v2 unattended-upgrades
systemctl enable --now docker

# Let the login user run docker without sudo (takes effect on next login).
if [ -n "$SUDO_USER" ]; then
  usermod -aG docker "$SUDO_USER"
fi

echo "==> Adding a 3 GB swap file (1 GiB RAM is too little for the Next.js build)"
if [ ! -f /swapfile ]; then
  fallocate -l 3G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "==> Turning on automatic security updates"
dpkg-reconfigure -f noninteractive unattended-upgrades

echo
echo "Done. Log out and back in (so the docker group applies), then:"
echo "  cp deploy/.env.prod.example .env && nano .env"
echo "  docker compose up -d --build"

# THENITISHKR Optional Self-Hosted Distribution Stack

Optional Docker Compose stack for a single **AWS EC2** instance (`t3.medium` or `t3.large`, Ubuntu 24.04, 30 GB EBS, ports `80` and `443` open):

## Included Services
1. **Listmonk (`mail.thenitishkr.in`)** — Bulk newsletter, subscriber lists, segments, templates, SMTP & SES delivery logs
2. **Umami (`analytics.thenitishkr.in`)** — Privacy-friendly website & campaign analytics
3. **Postiz (`social.thenitishkr.in`)** — Social media scheduling (X, LinkedIn, Instagram, Facebook) + Redis
4. **Remark42 (`comments.thenitishkr.in`)** — Self-hosted article comments
5. **Caddy** — Automatic HTTPS (Let's Encrypt) reverse proxy

## Quick Deploy on AWS EC2
1. Launch an Ubuntu 24.04 EC2 instance (`t3.medium` / `t3.large`) with security group ports `22`, `80`, `443` open.
2. Point DNS `A` records (`mail`, `analytics`, `social`, `comments`) to your EC2 public IP.
3. SSH into EC2 and run:
   ```bash
   git clone https://github.com/Tashima-Tarsh/thenitishkr.git
   cd thenitishkr/aws-stack
   cp .env.example .env
   nano .env   # add your service passwords
   chmod +x deploy-ec2.sh && ./deploy-ec2.sh
   ```

## Native publishing and legacy service retirement

Publishing uses the existing Cloudflare Pages newsroom at https://thenitishkr.in/newsroom-admin/ and Git-backed articles under `site/news/`. The optional AWS distribution services are independent.

If the former CMS was deployed, take a verified backup of its database and media first; stop its service using the previous Compose configuration before switching to this revision. This repository change never deletes databases, volumes, buckets, DNS records, or running infrastructure.

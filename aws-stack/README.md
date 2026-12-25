# THENITISHKR Self-Hosted AWS Newsroom & Newsletter Stack

All-in-one Docker Compose stack for a single **AWS EC2** instance (`t3.medium` or `t3.large`, Ubuntu 24.04, 30 GB EBS, ports `80` and `443` open):

## Included Services
1. **Payload CMS (`cms.thenitishkr.in`)** — Node 22 + `sharp` + PostgreSQL 16 + AWS Bedrock + Vercel SEO/AEO/GEO/Viral Engine
2. **Listmonk (`mail.thenitishkr.in`)** — Bulk newsletter, subscriber lists, segments, templates, SMTP & SES delivery logs
3. **Umami (`analytics.thenitishkr.in`)** — Privacy-friendly website & campaign analytics
4. **Postiz (`social.thenitishkr.in`)** — Social media scheduling (X, LinkedIn, Instagram, Facebook) + Redis
5. **Remark42 (`comments.thenitishkr.in`)** — Self-hosted article comments
6. **Caddy** — Automatic HTTPS (Let's Encrypt) reverse proxy

## Quick Deploy on AWS EC2
1. Launch an Ubuntu 24.04 EC2 instance (`t3.medium` / `t3.large`) with security group ports `22`, `80`, `443` open.
2. Point DNS `A` records (`mail`, `analytics`, `social`, `comments`, and optionally `cms`) to your EC2 public IP.
3. SSH into EC2 and run:
   ```bash
   git clone https://github.com/Tashima-Tarsh/thenitishkr.git
   cd thenitishkr/aws-stack
   cp .env.example .env
   nano .env   # add your passwords & AWS Bedrock keys
   chmod +x deploy-ec2.sh && ./deploy-ec2.sh
   ```

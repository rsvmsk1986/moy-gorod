#!/usr/bin/env bash
# Установка и обновление «Мой город» на VPS (Ubuntu 24.04, образ Beget «Node.js»: Node, nginx, PM2).
# Скрипт повторяемый: первый запуск ставит всё, следующие — обновляют код и перезапускают.
# Запускается из GitHub Actions (deploy.yml) по SSH: bash setup.sh <домен или пусто> <email для SSL>
set -euo pipefail

DOMAIN="${1:-}"
CERT_EMAIL="${2:-}"
APP=/opt/moy-gorod
REPO=https://github.com/rsvmsk1986/moy-gorod.git
export DEBIAN_FRONTEND=noninteractive

log() { echo -e "\n=== $*"; }

log "Пакеты"
need=()
command -v psql >/dev/null || need+=(postgresql postgresql-contrib)
command -v nginx >/dev/null || need+=(nginx)
command -v git >/dev/null || need+=(git)
command -v certbot >/dev/null || need+=(certbot python3-certbot-nginx)
if ((${#need[@]})); then apt-get update -q && apt-get install -yq "${need[@]}"; fi
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt-get install -yq nodejs
fi
command -v pm2 >/dev/null || npm install -g pm2

log "Своп (сборке сайта нужна память)"
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q /swapfile /etc/fstab || echo "/swapfile none swap sw 0 0" >> /etc/fstab
fi

log "PostgreSQL"
systemctl enable --now postgresql
if [ ! -f /root/.moygorod-db ]; then
  DBPASS=$(openssl rand -hex 16)
  sudo -u postgres psql -v ON_ERROR_STOP=1 -c "CREATE USER moygorod WITH PASSWORD '$DBPASS';" || sudo -u postgres psql -c "ALTER USER moygorod WITH PASSWORD '$DBPASS';"
  sudo -u postgres psql -c "CREATE DATABASE moygorod OWNER moygorod;" || true
  echo "$DBPASS" > /root/.moygorod-db && chmod 600 /root/.moygorod-db
fi
DBPASS=$(cat /root/.moygorod-db)

log "Код"
if [ -d "$APP/.git" ]; then
  git -C "$APP" fetch -q origin main && git -C "$APP" reset -q --hard origin/main
else
  git clone -q "$REPO" "$APP"
fi
cd "$APP"

if [ -n "$DOMAIN" ]; then BASE="https://$DOMAIN"; else BASE="http://$(curl -fsS4 ifconfig.me || hostname -I | awk '{print $1}')"; fi

log "Настройки (.env) — создаются один раз, секреты не перезаписываются"
if [ ! -f .env ]; then
  cat > .env <<EOF
DATABASE_URL=postgresql://moygorod:$DBPASS@localhost:5432/moygorod
API_PORT=4000
JWT_SECRET=$(openssl rand -hex 32)
IP_HASH_SALT=$(openssl rand -hex 16)
SMS_PROVIDER=console
AI_PROVIDER=off
ORD_PROVIDER=mock
NODE_ENV=production
EOF
fi
# Адреса зависят от домена — обновляем при каждом запуске
sed -i '/^WEB_ORIGIN=/d;/^NEXT_PUBLIC_API_URL=/d;/^API_INTERNAL_URL=/d' .env
{ echo "WEB_ORIGIN=$BASE"; echo "NEXT_PUBLIC_API_URL=$BASE/api"; echo "API_INTERNAL_URL=http://127.0.0.1:4000"; } >> .env
# Почта для кодов входа: ящик no-reply@<домен> на Beget, пароль — из секрета SMTP_PASSWORD
if [ -n "${SMTP_PASSWORD:-}" ] && [ -n "$DOMAIN" ]; then
  ENC=$(SMTP_PASSWORD="$SMTP_PASSWORD" node -e 'process.stdout.write(encodeURIComponent(process.env.SMTP_PASSWORD))')
  sed -i '/^SMTP_URL=/d;/^MAIL_FROM=/d' .env
  echo "SMTP_URL=smtps://no-reply%40$DOMAIN:$ENC@smtp.beget.com:465" >> .env
  echo "MAIL_FROM=\"Мой город <no-reply@$DOMAIN>\"" >> .env
  echo "Почта: no-reply@$DOMAIN через smtp.beget.com"
fi
# СМС с кодами входа: SMS.ru, ключ API — из секрета SMS_API_KEY
if [ -n "${SMS_API_KEY:-}" ]; then
  sed -i '/^SMS_PROVIDER=/d;/^SMS_API_KEY=/d' .env
  { echo "SMS_PROVIDER=smsru"; echo "SMS_API_KEY=$SMS_API_KEY"; } >> .env
  echo "СМС: SMS.ru подключён"
fi
# VK ID: публичный идентификатор приложения (OAuth 2.1 + PKCE, секрет не нужен)
if [ -n "${VKID_CLIENT_ID:-}" ]; then
  sed -i '/^VKID_CLIENT_ID=/d;/^NEXT_PUBLIC_VKID_CLIENT_ID=/d;/^VKID_REDIRECT_URI=/d' .env
  { echo "VKID_CLIENT_ID=$VKID_CLIENT_ID"; echo "NEXT_PUBLIC_VKID_CLIENT_ID=$VKID_CLIENT_ID"; echo "VKID_REDIRECT_URI=$BASE/auth/vk/callback"; } >> .env
  echo "VK ID: приложение $VKID_CLIENT_ID"
fi
set -a; . ./.env; set +a
ln -sf ../../.env apps/web/.env.production
ln -sf ../../.env apps/api/.env

log "Зависимости и сборка"
npm install --include=dev --no-audit --no-fund --legacy-peer-deps --loglevel=error
(cd apps/api && npx prisma generate && npx prisma db push --skip-generate && npx tsx prisma/seed.ts)
npm run build -w @moy-gorod/web

log "Источники новостей (первый проход парсера)"
(cd apps/api && timeout 600 npx tsx src/parser/run.ts) || echo "Парсер завершился с ошибкой — сайт работает, новости подтянутся по расписанию"

log "Запуск (PM2)"
pm2 startOrReload deploy/ecosystem.config.cjs --update-env
pm2 save
pm2 startup systemd -u root --hp /root >/dev/null 2>&1 || true

log "nginx"
if [ -n "$DOMAIN" ]; then SERVER_NAME="$DOMAIN www.$DOMAIN"; else SERVER_NAME="_"; fi
sed "s/__SERVER_NAME__/$SERVER_NAME/" deploy/nginx.conf > /etc/nginx/sites-available/moy-gorod
ln -sf /etc/nginx/sites-available/moy-gorod /etc/nginx/sites-enabled/moy-gorod
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

if [ -n "$DOMAIN" ] && [ ! -d "/etc/letsencrypt/live/$DOMAIN" ]; then
  log "SSL-сертификат Let's Encrypt"
  if [ -n "$CERT_EMAIL" ]; then EMAIL_ARGS=(-m "$CERT_EMAIL"); else EMAIL_ARGS=(--register-unsafely-without-email); fi
  CERT_CMD="certbot --nginx -n --agree-tos --redirect -d $DOMAIN -d www.$DOMAIN ${EMAIL_ARGS[*]}"
  if $CERT_CMD; then
    rm -f /etc/cron.d/moy-gorod-cert
  else
    # Новый домен виден в DNS не сразу (до нескольких часов) — сервер сам повторяет каждые 15 минут
    echo "Сертификат пока не выпущен (домен ещё не виден в DNS). Повтор — автоматически каждые 15 минут"
    echo "*/15 * * * * root $CERT_CMD >> /var/log/moy-gorod-cert.log 2>&1 && rm -f /etc/cron.d/moy-gorod-cert" > /etc/cron.d/moy-gorod-cert
  fi
fi

log "Проверка"
sleep 3
curl -fsS http://127.0.0.1:4000/health && echo
curl -fsS -o /dev/null -w "сайт: %{http_code}\n" http://127.0.0.1:3000/privacy
echo "Готово: $BASE"

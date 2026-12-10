#!/bin/bash
# One-time setup for The Line on Telegram. Run it yourself from this folder: ./telegram-setup.sh
# It asks for the bot token from @BotFather (typed, not shown, never saved to a file), makes a random webhook secret,
# stores both as Cloudflare secrets for the site and the daily sender, turns sending on, deploys the sender,
# and tells Telegram where to deliver messages. It prints neither secret.
set -euo pipefail
cd "$(dirname "$0")"
PROJECT=rileyrosebee-com
HOOK=https://rileyrosebee.com/api/line/telegram

read -r -s -p "Paste the bot token from @BotFather, then press Return: " TOKEN; echo
[[ "$TOKEN" =~ ^[0-9]+:[A-Za-z0-9_-]{30,}$ ]] || { echo "That does not look like a bot token. Nothing was changed."; exit 1; }
BOT=$(curl -s -K - <<<"url = \"https://api.telegram.org/bot$TOKEN/getMe\"" | sed -n 's/.*"username":"\([^"]*\)".*/\1/p')
[ -n "$BOT" ] || { echo "Telegram did not accept that token. Nothing was changed."; exit 1; }
echo "Bot: @$BOT"
SECRET=$(openssl rand -hex 24)

echo "1/4 Site secrets"
printf %s "$TOKEN"  | npx wrangler pages secret put TELEGRAM_BOT_TOKEN --project-name "$PROJECT"
printf %s "$SECRET" | npx wrangler pages secret put TELEGRAM_WEBHOOK_SECRET --project-name "$PROJECT"
printf 0            | npx wrangler pages secret put LINE_DRY_RUN --project-name "$PROJECT"

echo "2/4 Daily sender: deploy, then its secrets"
npx wrangler deploy
printf %s "$TOKEN" | npx wrangler secret put TELEGRAM_BOT_TOKEN
printf 0           | npx wrangler secret put LINE_DRY_RUN

echo "3/4 Webhook"
curl -s -K - <<EOC | grep -q '"ok":true' && echo "Webhook set." || { echo "Telegram refused the webhook. Run this script again."; exit 1; }
url = "https://api.telegram.org/bot$TOKEN/setWebhook"
data-urlencode = "url=$HOOK"
data-urlencode = "secret_token=$SECRET"
data-urlencode = "allowed_updates=[\"message\"]"
data-urlencode = "drop_pending_updates=true"
EOC

echo "4/4 Done. Tell Claude \"Telegram secrets are set\" so the site is redeployed with them,"
echo "then open rileyrosebee.com/goals, Menu, The Line, Connect Telegram, and tap Open Telegram."

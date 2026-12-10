// Cron Worker for the Line. Pages Functions cannot run Cron Triggers, so this small Worker does. It sends the one daily text.
// Bound to the same owner database. Secrets: TELEGRAM_BOT_TOKEN and LINE_DRY_RUN for Telegram (see telegram-setup.sh), or TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM, LINE_TO for texts.
import { runDaily } from "../functions/lib/line-handler.js";

export default {
  async scheduled(_event, env, ctx) { ctx.waitUntil(runDaily(env, env.DB).catch(() => {})); },
  async fetch() { return new Response("Not found.", { status: 404 }); },
};

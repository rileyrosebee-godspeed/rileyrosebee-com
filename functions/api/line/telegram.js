// Telegram webhook: POST /api/line/telegram. No cookie; Telegram's secret token header is the only way in.
// It answers Telegram at once and does the work after, so a slow model reply never makes Telegram retry.
import { sameSecret, tgOn } from "../../lib/line.js";
import { handleTelegram } from "../../lib/line-handler.js";

const H = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.DB || !tgOn(env) || !env.TELEGRAM_WEBHOOK_SECRET) return new Response("Not set up.", { status: 503, headers: H });
  if (!sameSecret(request.headers.get("X-Telegram-Bot-Api-Secret-Token"), env.TELEGRAM_WEBHOOK_SECRET)) return new Response("Forbidden.", { status: 403, headers: H });
  let update; try { update = await request.json(); } catch { return new Response("{}", { status: 200, headers: H }); }
  const work = handleTelegram(env, env.DB, update).catch(() => {});
  if (waitUntil) waitUntil(work); else await work;
  return new Response("{}", { status: 200, headers: H });
}
export const onRequest = () => new Response("Method not allowed.", { status: 405, headers: { Allow: "POST" } });

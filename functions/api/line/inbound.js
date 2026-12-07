// Twilio inbound webhook: POST /api/line/inbound. No cookie; the Twilio signature is the only way in.
// Replies go out through the REST API (so a retry can happen), and this route answers Twilio at once with empty TwiML.
import { validSignature } from "../../lib/line.js";
import { handleInbound } from "../../lib/line-handler.js";

const XML = { "Content-Type": "text/xml; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
const LOCAL = new Set(["localhost", "127.0.0.1"]);

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.DB) return new Response("Not set up.", { status: 500 });
  let params;
  try { params = Object.fromEntries(new URLSearchParams(await request.text())); } catch { return new Response("Bad request.", { status: 400 }); }
  const url = new URL(request.url);
  const ok = await validSignature(env.TWILIO_AUTH_TOKEN, url.origin + url.pathname + url.search, params, request.headers.get("X-Twilio-Signature"));
  if (!ok) return new Response("Forbidden.", { status: 403, headers: { "Cache-Control": "no-store" } });
  const apiBase = env.COACH_API_BASE && LOCAL.has(url.hostname) ? env.COACH_API_BASE : undefined;
  const work = handleInbound(env, env.DB, params, { apiBase }).catch(() => {});
  if (waitUntil) waitUntil(work); else await work;
  return new Response("<Response></Response>", { status: 200, headers: XML });
}
export const onRequest = () => new Response("Method not allowed.", { status: 405, headers: { Allow: "POST" } });

// Gate for the visualization lab. Static files under /goals/lab/ are only served with a valid goals session.
// Same cookie and same signature check as the goals API. No cookie or a bad one: back to the lock screen.
const COOKIE = "rr_goals";
const enc = new TextEncoder();

function unb64url(str) {
  const s = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function roleOf(env, request) {
  try {
    let token = "";
    for (const part of (request.headers.get("Cookie") || "").split(";")) {
      const i = part.indexOf("=");
      if (i > 0 && part.slice(0, i).trim() === COOKIE) token = part.slice(i + 1).trim();
    }
    if (!token || !env.SESSION_SECRET) return null;
    const [body, sig] = token.split(".");
    if (!body || !sig) return null;
    const key = await crypto.subtle.importKey("raw", enc.encode(env.SESSION_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    if (!(await crypto.subtle.verify("HMAC", key, unb64url(sig), enc.encode(body)))) return null;
    const { exp, role } = JSON.parse(new TextDecoder().decode(unb64url(body)));
    if (typeof exp !== "number" || exp <= Date.now() / 1000) return null;
    return role === "owner" || role === "demo" ? role : null;
  } catch { return null; }
}

export async function onRequest({ request, env }) {
  if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405 });
  const role = await roleOf(env, request);
  if (!role) return new Response(null, { status: 302, headers: { Location: "/goals/", "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
  const res = await env.ASSETS.fetch(request);
  const out = new Response(res.body, res);
  out.headers.set("Cache-Control", "private, no-store");
  out.headers.set("X-Robots-Tag", "noindex, nofollow");
  return out;
}

// Gate for /misstyx. The plan lives only in this functions folder, so no static file can be fetched around the gate.
import plan from "./_plan.html";
import welcome from "./_welcome.html";

const COOKIE = "mx_auth";
const MESSAGE = "misstyx-plan-access-v1";
const encoder = new TextEncoder();

const CSP = "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; " +
  "script-src 'unsafe-inline'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

async function hmac(key, message) {
  const k = await crypto.subtle.importKey("raw", encoder.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", k, encoder.encode(message)));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Compares two hex digests of equal length without stopping at the first difference.
function same(a, b) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function headers(type, cache, extra) {
  return {
    "Content-Type": type,
    "Cache-Control": cache,
    "X-Robots-Tag": "noindex",
    "Content-Security-Policy": CSP,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    ...extra,
  };
}

const json = (body, status, extra) =>
  new Response(JSON.stringify(body), { status, headers: headers("application/json", "no-store", extra) });

// no-transform stops Cloudflare from injecting scripts or rewriting the email address.
const html = (body, cache, request) =>
  new Response(request.method === "HEAD" ? null : body, { status: 200, headers: headers("text/html; charset=utf-8", cache) });

async function readPassword(request) {
  try {
    const type = request.headers.get("Content-Type") || "";
    const value = type.includes("application/json") ? (await request.json()).password : (await request.formData()).get("password");
    return typeof value === "string" ? value.slice(0, 200) : "";
  } catch {
    return "";
  }
}

export async function onRequest({ request, env }) {
  const password = env.MISSTYX_PASSWORD || "Aspen";
  const token = await hmac(password, MESSAGE);
  const path = new URL(request.url).pathname.replace(/\/+$/, "");

  if (request.method === "POST" && path === "/misstyx/unlock") {
    // Capitals do not matter: both sides are lowercased, then compared as digests.
    const given = (await readPassword(request)).trim().toLowerCase();
    const ok = same(await hmac(MESSAGE, given), await hmac(MESSAGE, password.toLowerCase()));
    if (!ok) {
      await new Promise((resolve) => setTimeout(resolve, 400));
      return json({ ok: false }, 401);
    }
    return json({ ok: true }, 200, {
      "Set-Cookie": `${COOKIE}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/misstyx; Max-Age=2592000`,
    });
  }

  if (request.method !== "GET" && request.method !== "HEAD") return json({ ok: false }, 405, { Allow: "GET, HEAD" });

  const cookies = (request.headers.get("Cookie") || "").split(";").map((c) => c.trim());
  const authed = cookies.some((c) => c.startsWith(COOKIE + "=") && same(c.slice(COOKIE.length + 1), token));
  if (!authed) return html(welcome, "no-store, no-transform", request);

  // One page only. Any other address under /misstyx leads to it.
  if (path !== "/misstyx") return Response.redirect(new URL("/misstyx/", request.url).href, 302);
  return html(plan, "private, no-store, no-transform", request);
}

// Thin fetch wrapper. Every call is same-origin JSON.
export class ApiError extends Error {
  constructor(status, data) { super((data && data.error) || "Couldn't save. Try again."); this.status = status; this.data = data; }
}
export async function api(method, path, body) {
  const opts = { method, credentials: "same-origin", headers: {} };
  if (method !== "GET") { opts.headers["Content-Type"] = "application/json"; if (method !== "DELETE") opts.body = JSON.stringify(body ?? {}); }
  const res = await fetch(`/api/${path}`, opts);
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (res.status === 401 && data && data.error === "locked") window.dispatchEvent(new Event("goals:locked"));
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

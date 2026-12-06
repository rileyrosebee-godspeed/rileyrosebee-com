// Shared data model for every lab prototype. Reads the authenticated API only.
// Under the demo role the API itself returns the fictional Sample Leader data, so no fallback data lives here.
import { api, ApiError } from "../../api.js";

export const DOMAIN_COLORS = {
  home: { fill: "#E5484D", dark: "#C2272D" },
  body: { fill: "#F76B15", dark: "#C2410C" },
  wealth: { fill: "#F5C518", dark: "#A16207" },
  craft: { fill: "#30A46C", dark: "#1B7F4F" },
  connection: { fill: "#3E63DD", dark: "#2F4CB3" },
};
export const ACCENT = "#8E4EC6";
// Non-color cue per domain (same idea as the hatch patterns on the flower).
export const DOMAIN_GLYPH = { home: "▲", body: "●", wealth: "◆", craft: "■", connection: "✦" };
export const TIERS = ["Core now", "Supporting", "Standalone"];

export const decimalYear = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return y + (Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1));
};
export const addDays = (iso, n) => { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
export const daysBetween = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);
export const fmtDate = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
export const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Deterministic pseudo random so shapes never jump between renders.
export function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export const hash = (str) => { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

export async function loadModel() {
  let session;
  try { session = await api("GET", "session"); } catch { session = { authed: false }; }
  if (!session.authed) { location.href = "/goals/"; return new Promise(() => {}); }
  const S = await api("GET", "state");
  return buildModel(S);
}

export function buildModel(S) {
  const domains = S.domains.map((d, i) => ({ ...d, idx: i, ...(DOMAIN_COLORS[d.id] || { fill: "#999", dark: "#555" }), glyph: DOMAIN_GLYPH[d.id] || "●" }));
  const dById = Object.fromEntries(domains.map((d) => [d.id, d]));
  const goals = S.goals.map((g) => ({ ...g, t: decimalYear(g.due), dom: dById[g.domain], bridgeDom: g.bridge ? dById[g.bridge] : null }));
  const gById = Object.fromEntries(goals.map((g) => [g.id, g]));
  // Timeline: snapshot days, then today. Progress at a day = the latest snapshot on or before it.
  const snaps = S.snapshots.slice().sort((a, b) => (a.day < b.day ? -1 : 1));
  const days = snaps.map((s) => s.day);
  if (!days.length || days[days.length - 1] !== S.today) days.push(S.today);
  function at(i) {
    const day = days[clamp(i, 0, days.length - 1)];
    if (day === S.today) return Object.fromEntries(goals.map((g) => [g.id, { progress: g.progress, status: g.status, exists: true }]));
    let snap = null;
    for (const s of snaps) { if (s.day <= day) snap = s; else break; }
    const out = {};
    for (const g of goals) {
      const s = snap && snap.data[g.id];
      out[g.id] = s ? { progress: s.progress, status: s.status, exists: true } : { progress: 0, status: "live", exists: !!snap || g.created_at.slice(0, 10) <= day };
    }
    return out;
  }
  // Goals as they stood on timeline index i. A new array of plain objects, safe to hand to renderers.
  const goalsAt = (i) => { const st = at(i); return goals.filter((g) => st[g.id].exists).map((g) => ({ ...g, progress: st[g.id].progress, status: st[g.id].status })); };
  // Practice rhythm: share of active practices done per day, per domain.
  const active = S.practices.filter((p) => p.active);
  const doneBy = new Map(S.checkins.filter((c) => c.done).map((c) => [`${c.practice_id}|${c.day}`, 1]));
  const rhythm = (domainId, day, span = 7) => {
    const ps = active.filter((p) => p.domain === domainId); if (!ps.length) return null;
    let n = 0, tot = 0;
    for (let k = 0; k < span; k++) for (const p of ps) { tot++; if (doneBy.get(`${p.id}|${addDays(day, -k)}`)) n++; }
    return n / tot;
  };
  const avg = (list) => (list.length ? list.reduce((s, g) => s + g.progress, 0) / list.length : 0);
  const domainAvg = (list, id) => avg(list.filter((g) => g.domain === id && g.status !== "parked"));
  const overall = (list) => avg(list.filter((g) => g.status !== "parked"));
  return { raw: S, today: S.today, role: S.role, name: S.name, domains, dById, goals, gById, days, at, goalsAt, rhythm, domainAvg, overall, wins: S.wins, practices: S.practices, todayT: decimalYear(S.today) };
}

export { ApiError };

// The one-sentence verdict on the landing. Pure: it reads goals and today's date and says what is true, nothing else.
// Slipped goals come first, then what is due within 90 days, then the nearest core goal. With nothing live, it says nothing.
import { fullDate } from "./flower-geometry.js?v=2";

const addDays = (iso, n) => { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };

export function verdictFor(goals, today) {
  const live = goals.filter((g) => g.status === "live" && g.progress < 100);
  if (!live.length) return "";
  const byDue = (a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.id < b.id ? -1 : 1);
  const slipped = live.filter((g) => g.due < today).sort(byDue)[0];
  if (slipped) return `${slipped.name} was due ${fullDate(slipped.due)}. Move it or finish it.`;
  const soon = addDays(today, 90);
  const g = live.filter((x) => x.due <= soon).sort(byDue)[0] || live.filter((x) => x.tier === 0).sort(byDue)[0] || live.slice().sort(byDue)[0];
  return `Next up: ${g.name}, due ${fullDate(g.due)}.`;
}

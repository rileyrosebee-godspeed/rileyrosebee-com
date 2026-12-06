// "Year in bloom" poster. Drawn straight onto a Canvas 2D from the layout data (no SVG-to-image step,
// which the strict img-src CSP would block). Real data stays in the authenticated client; nothing is uploaded.
import { COLORS, CX, CY, layout, radiusFor, axisAngle } from "../../flower.js?v=3";

const W = 1600, H = 2000;
export async function makePoster(model, goals, title = "Year in bloom") {
  try { await document.fonts.load('64px "Hand"'); } catch { /* fall back to cursive */ }
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d");
  g.fillStyle = "#fbf8f3"; g.fillRect(0, 0, W, H);
  const k = 1.6, ox = W / 2 - CX * k, oy = 1050 - CY * k; // scale the 680x640 flower into the canvas
  const T = (x, y) => [ox + x * k, oy + y * k];
  g.fillStyle = "#1d1f3a"; g.textAlign = "center";
  g.font = '120px "Hand", cursive'; g.fillText(title, W / 2, 190);
  g.font = "34px -apple-system, Helvetica, Arial, sans-serif"; g.fillStyle = "#595959";
  g.fillText(`${model.name.split(" ")[0]}  |  ${new Date(model.today + "T12:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}`, W / 2, 252);
  // rings
  g.strokeStyle = "#b9b4a8"; g.setLineDash([6, 10]); g.lineWidth = 2;
  for (const y of [2027, 2028, 2030, 2033, 2040, 2050]) { const [cx, cy] = T(CX, CY); g.beginPath(); g.arc(cx, cy, radiusFor(`${y}-01-01`) * k, 0, 7); g.stroke(); }
  g.setLineDash([]);
  // petals and blooms
  model.domains.forEach((d, i) => {
    const a = (axisAngle(i) * Math.PI) / 180, [cx, cy] = T(CX + 150 * Math.cos(a), CY + 150 * Math.sin(a));
    const live = goals.filter((x) => x.domain === d.id && x.status !== "parked");
    const avg = live.length ? live.reduce((s, x) => s + x.progress, 0) / live.length : 0, sc = 0.25 + 0.75 * (avg / 100);
    g.save(); g.translate(...T(CX, CY)); g.rotate(a); g.translate(150 * k, 0);
    g.beginPath(); g.ellipse(0, 0, 135 * k, 122 * k, 0, 0, 7); g.fillStyle = d.fill + "33"; g.fill(); g.strokeStyle = d.dark; g.lineWidth = 3; g.stroke();
    g.restore();
    g.save(); g.translate(...T(CX, CY)); g.rotate(a); g.scale(sc, sc); g.translate(150 * k, 0);
    g.beginPath(); g.ellipse(0, 0, 135 * k, 122 * k, 0, 0, 7); g.fillStyle = d.fill + "88"; g.fill(); g.restore();
    const [lx, ly] = T(CX + 290 * Math.cos(a), CY + 290 * Math.sin(a));
    g.fillStyle = d.dark; g.font = "bold 40px -apple-system, Helvetica, Arial, sans-serif";
    g.textAlign = Math.cos(a) > 0.3 ? "left" : Math.cos(a) < -0.3 ? "right" : "center"; g.fillText(`${d.label}  ${Math.round(avg)}%`, lx, ly + 10);
  });
  // goals
  const pos = layout(goals, model.domains);
  for (const gl of goals) {
    const p = pos[gl.id]; if (!p) continue; const [x, y] = T(p.x, p.y), r = p.r * k;
    g.lineWidth = 4; g.strokeStyle = "#d4d0c6"; g.beginPath(); g.arc(x, y, r + 6, 0, 7); g.stroke();
    const f = gl.status === "done" ? 1 : gl.progress / 100;
    if (f > 0) { g.strokeStyle = "#1d1f3a"; g.beginPath(); g.arc(x, y, r + 6, -Math.PI / 2, -Math.PI / 2 + f * 2 * Math.PI); g.stroke(); }
    g.fillStyle = gl.tier === 0 || gl.status === "done" ? "#1d1f3a" : gl.tier === 1 ? "#5a5d78" : "#fff"; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    if (gl.tier === 2 && gl.status !== "done") { g.strokeStyle = "#1d1f3a"; g.lineWidth = 3; g.stroke(); }
  }
  // hub
  const [hx, hy] = T(CX, CY); g.fillStyle = "#fff"; g.beginPath(); g.arc(hx, hy, 90, 0, 7); g.fill(); g.strokeStyle = "#8E4EC6"; g.lineWidth = 8; g.stroke();
  const live = goals.filter((x) => x.status !== "parked"), ov = live.length ? Math.round(live.reduce((s, x) => s + x.progress, 0) / live.length) : 0;
  g.fillStyle = "#1d1f3a"; g.textAlign = "center"; g.font = "bold 54px -apple-system, Helvetica, Arial, sans-serif"; g.fillText(`${ov}%`, hx, hy + 18);
  g.font = "30px -apple-system, Helvetica, Arial, sans-serif"; g.fillStyle = "#595959";
  g.fillText(`${goals.filter((x) => x.status === "done").length} done  |  ${goals.length} goals  |  2026 to 2050`, W / 2, H - 120);
  return new Promise((res) => c.toBlob(res, "image/png"));
}
export function download(blob, name) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// Small smoothing and layout helpers for the river. No libraries.

// Fritsch-Carlson monotone slopes for points (xs[i], ys[i]).
export function slopes(xs, ys) {
  const n = xs.length, d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  if (n < 2) return m;
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return m;
}
const f = (v) => v.toFixed(1);
// Cubic path segment list from index a to b (inclusive), moving forward, starting with M or L.
export function fwd(xs, ys, m, a, b, first = "M") {
  let p = `${first}${f(xs[a])} ${f(ys[a])}`;
  for (let i = a; i < b; i++) { const dx = (xs[i + 1] - xs[i]) / 3; p += `C${f(xs[i] + dx)} ${f(ys[i] + m[i] * dx)} ${f(xs[i + 1] - dx)} ${f(ys[i + 1] - m[i + 1] * dx)} ${f(xs[i + 1])} ${f(ys[i + 1])}`; }
  return p;
}
// Same curve walked backward from b to a, continuing a path with L.
export function back(xs, ys, m, a, b) {
  let p = `L${f(xs[b])} ${f(ys[b])}`;
  for (let i = b; i > a; i--) { const dx = (xs[i] - xs[i - 1]) / 3; p += `C${f(xs[i] - dx)} ${f(ys[i] - m[i] * dx)} ${f(xs[i - 1] + dx)} ${f(ys[i - 1] + m[i - 1] * dx)} ${f(xs[i - 1])} ${f(ys[i - 1])}`; }
  return p;
}
// Closed ribbon between a top and bottom boundary over samples a..b.
export function ribbon(xs, top, bot, mt, mb, a, b) {
  return fwd(xs, top, mt, a, b) + back(xs, bot, mb, a, b) + "Z";
}

// Byron and Wattenberg wiggle baseline. F[i][j] = thickness of stream i at sample j.
// Returns top edge of the first stream at each sample (streams stack downward from it).
export function wiggle(F) {
  const n = F.length, m = F[0].length, base = new Array(m).fill(0);
  let y = 0;
  for (let j = 1; j < m; j++) {
    let s1 = 0, s2 = 0;
    for (let i = 0; i < n; i++) {
      let s3 = (F[i][j] - F[i][j - 1]) / 2;
      for (let k = 0; k < i; k++) s3 += F[k][j] - F[k][j - 1];
      s1 += F[i][j]; s2 += s3 * F[i][j];
    }
    base[j - 1] = y;
    if (s1) y -= s2 / s1;
  }
  base[m - 1] = y;
  return base;
}
// Linear interpolation of a sampled series at x (clamped).
export function interp(xs, ys, x) {
  if (x <= xs[0]) return ys[0];
  if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
  let lo = 0, hi = xs.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xs[mid] <= x) lo = mid; else hi = mid; }
  const t = (x - xs[lo]) / (xs[hi] - xs[lo]);
  return ys[lo] + t * (ys[hi] - ys[lo]);
}

// Model prices, in dollars per million tokens. The ONLY place a price lives: cost math elsewhere reads this file.
// Source: Anthropic's official pricing page (platform.claude.com/docs/en/about-claude/pricing), read 2026-12-08. Prompts up to 100K tokens (ours are about 2K).
// Re-read the page and change this file when prices change; nothing else needs to move.
export const PRICING = {
  asOf: "2026-12-08",
  source: "https://platform.claude.com/docs/en/about-claude/pricing",
  models: {
    "claude-haiku-5-5": { in: 0.10, out: 0.50, cache_read: 0.01, cache_write_5m: 0.125, cache_write_1h: 0.20, batch_in: 0.05, batch_out: 0.25, note: "1 hour write rate is $0.20 on Anthropic's Haiku page; one other table lists only the 5 minute rate. Re-check before relying on 1h." },
    "claude-sonnet-5-5": { in: 2.00, out: 10.00, cache_read: 0.10, cache_write_5m: 2.50, cache_write_1h: 4.00, batch_in: 1.00, batch_out: 5.00 },
  },
  // cheapest first. A reply that fails a rule check is written again once on the next rung up.
  ladder: ["claude-haiku-5-5", "claude-sonnet-5-5"],
  minCacheable: { "claude-haiku-5-5": 512, "claude-sonnet-5-5": 512 },   // tokens; docs disagree for Haiku 5.5, so caching is verified with real calls, not assumed
};
export const stepUp = (model) => { const i = PRICING.ladder.indexOf(model); return i >= 0 && i < PRICING.ladder.length - 1 ? PRICING.ladder[i + 1] : null; };
export function costUsd(model, u = {}, ttl = "5m") {
  const p = PRICING.models[model]; if (!p) return 0;
  const w = ttl === "1h" ? p.cache_write_1h : p.cache_write_5m;
  return ((u.input_tokens || 0) * p.in + (u.output_tokens || 0) * p.out + (u.cache_read_input_tokens || 0) * p.cache_read + (u.cache_creation_input_tokens || 0) * w) / 1e6;
}

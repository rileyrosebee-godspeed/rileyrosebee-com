// Gallery of lab prototypes. No data here: only links, a thumbnail (sample data) and a one-line verdict.
import { api } from "../api.js";
import { h } from "./lib/ui.js";

const session = await api("GET", "session").catch(() => ({ authed: false }));
if (!session.authed) location.href = "/goals/";

const ITEMS = [
  { slug: "flower", title: "Evolved Flower", line: "The baseline: same flower, now with a heart, numbers, history and a starved-area nudge.", q: "Best for: where am I, feel" },
  { slug: "constellation", title: "Constellation", line: "Goals as stars in five clusters, bridges as links, progress as a lit trail.", q: "Best for: feel, whole-life glance" },
  { slug: "tree", title: "Tree", line: "One growing tree: buds, blooms and fruit, with rings for daily rhythm.", q: "Best for: growth, feel" },
  { slug: "terrain", title: "Terrain", line: "A ridge panorama with 2050 on the horizon and a trail climbed to the progress mark.", q: "Best for: time horizon, feel" },
  { slug: "river", title: "Time River", line: "Five braided streams that widen with rhythm in the past and with what comes due ahead.", q: "Best for: momentum, balance" },
  { slug: "orbit", title: "Orbit", line: "Areas as planets, goals as moons whose phase is progress and distance is time.", q: "Best for: time horizon, feel" },
  { slug: "quilt", title: "Quarter Quilt (wildcard)", line: "A woven life calendar, 25 years by four quarters. The honest ruler for what is near and far.", q: "Best for: time horizon" },
  { slug: "lenses", title: "Lenses", line: "One goal system, four layouts, marks that travel between them.", q: "Best for: all of them, one at a time" },
];
const card = (it) => h("a", { class: "gal-card", href: `/goals/lab/${it.slug}/` },
  h("img", { src: `/goals/lab/shots/${it.slug}.png`, alt: `${it.title}, sample data`, loading: "lazy", width: 1200, height: 750 }),
  h("div", { class: "gal-t" }, h("h2", {}, it.title), h("p", {}, it.line), h("p", { class: "gal-q" }, it.q)));
document.getElementById("root").append(
  h("header", { class: "lab-head" }, h("a", { class: "lab-back", href: "/goals/" }, "← Goals"),
    h("div", {}, h("h1", {}, "Visualization lab"), h("p", { class: "kicker" }, "Eight ways to see and feel one goal system."))),
  h("main", { class: "lab-main", id: "main" },
    h("p", { class: "gal-intro" }, session.role === "demo" ? "You are looking at sample data. Every picture below is drawn from the same goals, in a different way." : "Every picture below is drawn from your live goals, in a different way. Nothing here changes your data."),
    h("div", { class: "gal-grid" }, ITEMS.map(card)),
    h("p", { class: "gal-foot" }, "Prototypes for choosing a direction. They read your data and never write it.")));

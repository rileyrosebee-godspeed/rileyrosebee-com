// Runs before the first paint (a classic script in the head), so the page never shows a flash of the wrong sky.
// It sets the theme, and marks the page as waiting for its opening so the dusk veil is already in place.
try {
  var q = new URLSearchParams(location.search).get("theme"); if (q === "light" || q === "dark") localStorage.setItem("goals_theme", q);
  var saved = localStorage.getItem("goals_theme");
  document.documentElement.dataset.theme = saved === "light" || saved === "dark" ? saved : "light";
  var seen = sessionStorage.getItem("goals_intro") === "1", still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!seen && !still) document.documentElement.classList.add("opening-pending");
} catch (e) { document.documentElement.dataset.theme = "light"; }

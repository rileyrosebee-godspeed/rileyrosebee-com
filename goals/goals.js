// Boot: show the lock screen or, with a valid session, load the app. No goal data lives in this file.
import { api, ApiError } from "./api.js";

// Theme: daylight glass or night glass. First visit follows the system setting. The choice is remembered.
try {
  const q = new URLSearchParams(location.search).get("theme"); if (q === "light" || q === "dark") localStorage.setItem("goals_theme", q);
  const saved = localStorage.getItem("goals_theme");
  document.documentElement.dataset.theme = saved === "light" || saved === "dark" ? saved : (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
} catch { document.documentElement.dataset.theme = "light"; }
const login = document.getElementById("login");
const form = document.getElementById("login-form");
const msg = document.getElementById("login-msg");
const app = document.getElementById("app");
let started = false;
// Start the heavy module and the data request at once, so nothing waits on a round trip it does not need.
const modP = import("./app.js?v=23"); modP.catch(() => {});
const stateP = api("GET", "state"); stateP.catch(() => {});

async function start(state) {
  login.hidden = true;
  app.hidden = false;
  if (started) return;
  started = true;
  document.documentElement.classList.add("dashmode");
  app.querySelector(".boot")?.remove();
  const mod = await modP;
  mod.mount(app, state);
}

function showLogin() {
  app.hidden = true;
  login.hidden = false;
  document.getElementById("pw").focus();
}

async function boot() {
  try {
    const { authed } = await api("GET", "session");
    if (!authed) { showLogin(); return; }
    await start(await stateP);
  }
  catch (e) { if (e instanceof ApiError && e.status === 401) showLogin(); else { showLogin(); msg.textContent = "Couldn't load. Try again."; } }
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  msg.textContent = "";
  const pw = document.getElementById("pw");
  try {
    await api("POST", "login", { password: pw.value });
    pw.value = "";
    await start(await api("GET", "state"));
  } catch (err) {
    msg.textContent = err instanceof ApiError ? err.message : "Couldn't load. Try again.";
    pw.select();
  }
});

window.addEventListener("goals:locked", () => { if (started) location.reload(); });
boot();

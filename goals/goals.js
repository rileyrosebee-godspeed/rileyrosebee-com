// Boot: show the lock screen or, with a valid session, load the app. No goal data lives in this file.
import { api, ApiError } from "./api.js";

try { const q = new URLSearchParams(location.search).get("theme"); if (q === "light" || q === "dark") localStorage.setItem("goals_theme", q); document.documentElement.dataset.theme = localStorage.getItem("goals_theme") || "dark"; } catch { document.documentElement.dataset.theme = "dark"; }
const login = document.getElementById("login");
const form = document.getElementById("login-form");
const msg = document.getElementById("login-msg");
const app = document.getElementById("app");
let started = false;

async function start(state) {
  login.hidden = true;
  app.hidden = false;
  if (started) return;
  started = true;
  document.documentElement.classList.add("dashmode");
  const mod = await import("./app.js?v=18");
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
    await start(await api("GET", "state"));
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

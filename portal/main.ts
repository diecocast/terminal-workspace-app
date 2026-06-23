import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import "./style.css";

const THEME = {
  background: "#0b0d13", foreground: "#d7dae3", cursor: "#8f74ff", cursorAccent: "#0b0d13",
  selectionBackground: "rgba(124,92,255,0.30)",
  black: "#1b1e29", red: "#ff6b6b", green: "#5cd6a0", yellow: "#f5c451", blue: "#6aa6ff",
  magenta: "#c08cff", cyan: "#56d4dd", white: "#c7ccd9", brightBlack: "#4a4f60", brightRed: "#ff8585",
  brightGreen: "#7be3b6", brightYellow: "#ffd778", brightBlue: "#8fbcff", brightMagenta: "#d3a9ff",
  brightCyan: "#7ee6ee", brightWhite: "#f0f2f7",
};

// ---- SVG icons (consistent with the desktop app) ----
const P: Record<string, string> = {
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  terminal: '<path d="M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z"/><path d="m7 9 3 3-3 3M13 15h4"/>',
  claude: '<path d="M12 2.6c.3 2.9 1.4 4.4 3.3 4.9-1.9.5-3 2-3.3 4.9-.3-2.9-1.4-4.4-3.3-4.9 1.9-.5 3-2 3.3-4.9Zm5.6 7.2c.2 1.7.9 2.6 2 2.9-1.1.3-1.8 1.2-2 2.9-.2-1.7-.9-2.6-2-2.9 1.1-.3 1.8-1.2 2-2.9ZM7.5 13c.2 1.5.8 2.3 1.8 2.6-1 .3-1.6 1.1-1.8 2.6-.2-1.5-.8-2.3-1.8-2.6 1-.3 1.6-1.1 1.8-2.6Z" fill="currentColor" stroke="none"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18"/>',
  power: '<path d="M12 3v9M6.4 6.4a8 8 0 1 0 11.2 0"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M9.9 5.2A9.5 9.5 0 0 1 12 5c6.5 0 10 7 10 7a16 16 0 0 1-3.3 4M6.4 6.4A16 16 0 0 0 2 12s3.5 7 10 7a9.5 9.5 0 0 0 4-.9M3 3l18 18M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm9 9-9 5-9-5m18 4-9 5-9-5"/>',
  rocket: '<path d="M14 4c3 0 6 3 6 6-1.5 4.5-6 8-6 8l-3-1-3-3-1-3s3.5-4.5 8-6Z"/><circle cx="14.5" cy="9.5" r="1.4"/><path d="M7 14c-2 1-2.5 4-2.5 4s3-.5 4-2.5"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" fill="currentColor" stroke="none"/>',
  beaker: '<path d="M9 3h6M10 3v6L5 18a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 14h9"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 2.5 15 0 18M12 3c-2.5 2.5-2.5 15 0 18"/>',
  cube: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Zm0 0v18m8-13.5L12 12 4 7.5"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6.3 6.3l2.5 2.5M15.2 15.2l2.5 2.5M6.3 17.7l2.5-2.5M15.2 8.8l2.5-2.5"/>',
};
function svg(name: string): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || P.layers}</svg>`;
}
const WS_ICON = (name: string) => (P[name] ? name : "layers");

const app = document.getElementById("app")!;
let token = localStorage.getItem("tw_token") || "";
let ws: WebSocket | null = null;
let state: any = null;
let agentOnline = false;
let currentWs: string | null = null;
let currentTerm: string | null = null;
let selectNewest = false; // after creating a workspace from here, jump into it
let term: Terminal | null = null;
let fit: FitAddon | null = null;

function buzz(ms = 8) { try { navigator.vibrate?.(ms); } catch {} }
function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64); const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}
function send(o: any) { if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(o)); }
// Tell the PC to resize the PTY to THIS screen, so TUIs (Claude Code) reflow
// to the phone width instead of wrapping a desktop-width layout.
function sendResize() {
  if (currentTerm && term && term.cols && term.rows) send({ t: "resize", id: currentTerm, cols: term.cols, rows: term.rows });
}
function esc(s: string) { return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string)); }

// Keep the layout above the mobile keyboard via the visual viewport.
let resizeDebounce: ReturnType<typeof setTimeout> | undefined;
function applyViewport() {
  const vv = (window as any).visualViewport;
  const h = vv ? vv.height : window.innerHeight;
  document.documentElement.style.setProperty("--app-h", h + "px");
  try { fit?.fit(); } catch {}
  if (resizeDebounce) clearTimeout(resizeDebounce);
  resizeDebounce = setTimeout(sendResize, 200);
}
(window as any).visualViewport?.addEventListener("resize", applyViewport);
window.addEventListener("resize", applyViewport);

// ============================ Login ============================
function renderLogin(msg = "") {
  app.innerHTML = `
    <div class="login"><div class="login-card">
      <div class="brand">
        <span class="brand-mark">${svg("terminal")}</span>
        <div><h1>Terminal Workspace</h1><p>Acceso remoto a tu PC</p></div>
      </div>
      <div class="field">
        <input id="pw" type="password" placeholder="Contraseña" autocomplete="current-password" aria-label="Contraseña" />
        <button class="eye" id="eye" type="button" aria-label="Mostrar/ocultar contraseña">${svg("eye")}</button>
      </div>
      <button class="btn" id="go">Entrar</button>
      <div class="err" id="err">${esc(msg)}</div>
    </div></div>`;
  const pw = document.getElementById("pw") as HTMLInputElement;
  const eye = document.getElementById("eye")!;
  eye.onclick = () => { pw.type = pw.type === "password" ? "text" : "password"; eye.innerHTML = svg(pw.type === "password" ? "eye" : "eyeOff"); };
  const go = () => doLogin(pw.value);
  document.getElementById("go")!.onclick = go;
  pw.onkeydown = (e) => { if (e.key === "Enter") go(); };
  pw.focus();
}
async function doLogin(pw: string) {
  const btn = document.getElementById("go") as HTMLButtonElement;
  const err = document.getElementById("err")!;
  btn.disabled = true; btn.innerHTML = `<span class="spin"></span>`;
  try {
    const r = await fetch("/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: pw }) });
    if (!r.ok) { renderLogin(r.status === 429 ? "Demasiados intentos. Espera unos minutos." : "Contraseña incorrecta."); return; }
    const d = await r.json();
    token = d.token; localStorage.setItem("tw_token", token); buzz(12); startShell();
  } catch { renderLogin("Error de red. Reintenta."); }
}
function logout() { localStorage.removeItem("tw_token"); token = ""; try { ws?.close(); } catch {} ws = null; term = null; fit = null; renderLogin(); }

// ============================ Shell ============================
function startShell() {
  app.innerHTML = `
    <div class="shell" style="height:var(--app-h,100%)">
      <header class="topbar">
        <button class="ic-btn" id="menuBtn" aria-label="Abrir workspaces">${svg("menu")}</button>
        <div class="ws-title"><span class="ws-mark" id="wsMark"></span><span class="nm"><b id="wsName">—</b><small id="wsPath"></small></span></div>
        <span class="status-pill"><span class="dot" id="dot"></span><span class="lbl" id="statustxt">conectando…</span></span>
        <button class="ic-btn primary" id="newBtn" aria-label="Nuevo terminal">${svg("plus")}</button>
      </header>
      <div class="body">
        <aside class="drawer" id="drawer" aria-label="Workspaces">
          <div class="drawer-head"><span class="ttl">Workspaces</span><button class="ic-btn" id="drawerClose" aria-label="Cerrar">${svg("close")}</button></div>
          <div class="drawer-list" id="wslist"></div>
          <div class="drawer-foot"><button class="logout-btn" id="logout">${svg("power")} Cerrar sesión</button></div>
        </aside>
        <div class="content">
          <div class="tabs" id="tabs"></div>
          <main class="term-wrap"><div id="xterm"></div><div class="empty" id="empty" style="display:none"></div></main>
          <div class="keybar" id="keybar"></div>
        </div>
      </div>
      <div class="scrim" id="scrim"></div>
      <div class="sheet" id="sheet">
        <div class="grip"></div>
        <div class="sheet-title">Nuevo terminal</div>
        <div id="sheetOpts"></div>
      </div>
      <div class="sheet" id="wsSheet">
        <div class="grip"></div>
        <div class="sheet-title">Nuevo workspace</div>
        <div id="wsForm"></div>
      </div>
    </div>`;
  applyViewport();
  document.getElementById("menuBtn")!.onclick = () => toggleDrawer(true);
  document.getElementById("drawerClose")!.onclick = () => toggleDrawer(false);
  document.getElementById("logout")!.onclick = logout;
  document.getElementById("newBtn")!.onclick = openSheet;
  document.getElementById("scrim")!.onclick = () => { toggleDrawer(false); closeSheet(); };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { toggleDrawer(false); closeSheet(); } });
  buildKeybar();
  connect();
}

// Accessory key bar (mobile): send control keys TUIs need without a real keyboard.
function buildKeybar() {
  const bar = document.getElementById("keybar");
  if (!bar) return;
  const keys: { label: string; seq: string }[] = [
    { label: "Esc", seq: "\x1b" },
    { label: "Tab", seq: "\t" },
    { label: "Ctrl C", seq: "\x03" },
    { label: "↑", seq: "\x1b[A" },
    { label: "↓", seq: "\x1b[B" },
    { label: "←", seq: "\x1b[D" },
    { label: "→", seq: "\x1b[C" },
  ];
  bar.innerHTML = "";
  for (const k of keys) {
    const b = document.createElement("button");
    b.className = "key"; b.textContent = k.label;
    // pointerdown + preventDefault keeps the on-screen keyboard from closing.
    b.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (currentTerm) { send({ t: "input", id: currentTerm, data: k.seq }); buzz(6); term?.focus(); }
    });
    bar.appendChild(b);
  }
}

function connect() {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  ws = new WebSocket(`${proto}://${location.host}/client?token=${encodeURIComponent(token)}`);
  ws.onmessage = onMsg;
  ws.onclose = () => { setStatus(); setTimeout(() => { if (token) connect(); }, 1500); };
}
function onMsg(e: MessageEvent) {
  let m: any; try { m = JSON.parse(e.data); } catch { return; }
  if (m.type === "agent_status") { agentOnline = m.online; if (m.online) send({ t: "hello" }); setStatus(); return; }
  if (m.t === "snapshot") { state = m.state; onSnapshot(); return; }
  if ((m.t === "out" || m.t === "replay") && m.id === currentTerm && term) { term.write(b64ToBytes(m.b64)); return; }
  if (m.t === "exit" && m.id === currentTerm && term) { term.write("\r\n\x1b[38;5;244m── proceso terminó ──\x1b[0m\r\n"); return; }
}

function setStatus() {
  const dot = document.getElementById("dot"); const txt = document.getElementById("statustxt");
  if (!dot || !txt) return;
  const online = agentOnline && ws?.readyState === WebSocket.OPEN;
  dot.className = "dot" + (online ? " on" : "");
  txt.textContent = online ? "PC en línea" : "PC desconectado";
}

function onSnapshot() {
  setStatus();
  if (selectNewest && state.workspaces[state.activeWorkspaceId]) {
    currentWs = state.activeWorkspaceId; currentTerm = null; selectNewest = false;
  }
  if (!currentWs || !state.workspaces[currentWs]) currentWs = state.activeWorkspaceId;
  const wsObj = currentWs ? state.workspaces[currentWs] : null;
  const ids: string[] = wsObj?.terminalIds || [];
  if (!currentTerm || !ids.includes(currentTerm)) selectTerminal(ids.length ? ids[ids.length - 1] : null, true);
  updateTitle(); renderDrawer(); renderTabs();
}

function updateTitle() {
  const w = currentWs ? state?.workspaces[currentWs] : null;
  const mark = document.getElementById("wsMark");
  const nm = document.getElementById("wsName");
  const pa = document.getElementById("wsPath");
  if (!w || !mark || !nm || !pa) return;
  mark.style.background = `${w.color}22`; mark.style.color = w.color;
  mark.innerHTML = svg(WS_ICON(w.icon));
  nm.textContent = w.name;
  pa.textContent = w.cwd || "Sin carpeta";
}

function wsRow(id: string, w: any, isHidden: boolean) {
  const count = (w.terminalIds || []).length;
  const processing = (w.terminalIds || []).some((t: string) => state.busyTerminals[t]);
  const row = document.createElement("button");
  row.className = "ws-row" + (id === currentWs && !isHidden ? " active" : "") + (isHidden ? " is-hidden" : "");
  let right = "";
  if (isHidden) right = `<span class="ws-eye" title="Mostrar">${svg("eye")}</span>`;
  else if (processing) right = `<span class="mini-spin"></span>`;
  else if (state.unseenWorkspaces[id]) right = `<span class="unseen-dot"></span>`;
  else if (count) right = `<span class="badge">${count}</span>`;
  row.innerHTML =
    `<span class="sq" style="background:${w.color}22;color:${w.color}">${svg(WS_ICON(w.icon))}</span>` +
    `<span class="meta"><b>${esc(w.name)}</b><small>${esc(w.cwd || "Sin carpeta")}</small></span>` +
    right;
  row.onclick = () => {
    buzz();
    if (isHidden) {
      send({ t: "act", action: "setWorkspaceHidden", args: [id, false] }); // reactivate
      currentWs = id; currentTerm = null;
    } else {
      currentWs = id; currentTerm = null;
      const ids: string[] = w.terminalIds || [];
      selectTerminal(ids.length ? ids[ids.length - 1] : null, false);
      updateTitle(); renderDrawer(); renderTabs();
    }
    if (window.innerWidth < 900) toggleDrawer(false);
  };
  return row;
}

function renderDrawer() {
  const list = document.getElementById("wslist");
  if (!list || !state) return;
  list.innerHTML = "";
  const hidden: string[] = [];
  for (const id of state.workspaceOrder as string[]) {
    const w = state.workspaces[id];
    if (!w) continue;
    if (w.hidden) { hidden.push(id); continue; }
    list.appendChild(wsRow(id, w, false));
  }
  // New workspace
  const add = document.createElement("button");
  add.className = "ws-row ws-add";
  add.innerHTML = `<span class="sq ghost">${svg("plus")}</span><span class="meta"><b>Nuevo workspace</b><small>Crear con carpeta y cuenta</small></span>`;
  add.onclick = () => openWsSheet();
  list.appendChild(add);
  // Hidden (reactivatable)
  if (hidden.length) {
    const h = document.createElement("div");
    h.className = "drawer-sub";
    h.textContent = `Ocultos (${hidden.length}) · toca para mostrar`;
    list.appendChild(h);
    for (const id of hidden) list.appendChild(wsRow(id, state.workspaces[id], true));
  }
}

function renderTabs() {
  const tabs = document.getElementById("tabs");
  if (!tabs || !state) return;
  tabs.innerHTML = "";
  const wsObj = currentWs ? state.workspaces[currentWs] : null;
  const ids: string[] = wsObj?.terminalIds || [];
  if (!ids.length) { tabs.innerHTML = `<span class="tabs-empty">Sin terminales — toca + para abrir uno</span>`; return; }
  for (const tid of ids) {
    const t = state.terminals[tid];
    if (!t) continue;
    const busy = state.busyTerminals[tid];
    const tab = document.createElement("div");
    tab.className = "tab" + (tid === currentTerm ? " active" : "");
    tab.innerHTML =
      `<span class="t-ic">${svg(t.kind === "claude" ? "claude" : "terminal")}</span>` +
      `<span class="t-name">${esc(t.title)}</span>` +
      (busy ? `<span class="t-spin"></span>` : "") +
      `<button class="t-close" aria-label="Cerrar">${svg("close")}</button>`;
    (tab.querySelector(".t-close") as HTMLElement).onclick = (e) => { e.stopPropagation(); send({ t: "act", action: "closeTerminal", args: [tid] }); buzz(); };
    tab.onclick = () => selectTerminal(tid, false);
    tabs.appendChild(tab);
  }
}

function openSheet() {
  const opts = document.getElementById("sheetOpts");
  if (!opts || !state) return;
  const hasWork = (state.shells || []).some((s: any) => s.id === "claude-work");
  const hasClaude = (state.shells || []).some((s: any) => s.kind === "claude");
  let html = "";
  if (hasClaude) {
    html += optHtml("claude", "claude", "Claude Code · Personal", "Inicia <code>claude</code>", "claude-personal");
    if (hasWork) html += optHtml("claude", "briefcase", "Claude Code · Work", "Inicia <code>claude-work</code>", "claude-work");
  }
  html += optHtml("", "terminal", "Shell", "PowerShell / shell por defecto", "shell");
  opts.innerHTML = html;
  opts.querySelectorAll<HTMLElement>(".sheet-opt").forEach((el) => {
    el.onclick = () => {
      const a = el.dataset.act!;
      if (a === "claude-personal") doLaunch({ kind: "claude", account: "personal" });
      else if (a === "claude-work") doLaunch({ kind: "claude", account: "work" });
      else doLaunch({ kind: "shell" });
    };
  });
  document.getElementById("scrim")!.classList.add("show");
  document.getElementById("sheet")!.classList.add("open");
}
function optHtml(cls: string, icon: string, title: string, sub: string, act: string) {
  return `<button class="sheet-opt ${cls}" data-act="${act}"><span class="o-ic">${svg(icon)}</span><span>${esc(title)}<small>${sub}</small></span></button>`;
}
function closeSheet() {
  document.getElementById("sheet")?.classList.remove("open");
  document.getElementById("wsSheet")?.classList.remove("open");
  document.getElementById("scrim")?.classList.remove("show");
}

// Create-workspace form (name + folder + Claude account).
function openWsSheet() {
  const f = document.getElementById("wsForm");
  if (!f || !state) return;
  const hasWork = (state.shells || []).some((s: any) => s.id === "claude-work");
  f.innerHTML =
    `<label class="sheet-lbl">Nombre</label>` +
    `<input class="sheet-input" id="wsNameInput" placeholder="Mi proyecto" autocomplete="off" />` +
    `<label class="sheet-lbl">Carpeta (opcional)</label>` +
    `<input class="sheet-input mono" id="wsCwdInput" placeholder="D:\\Github\\mi-proyecto" autocomplete="off" autocapitalize="off" spellcheck="false" />` +
    (hasWork
      ? `<label class="sheet-lbl">Cuenta de Claude</label><div class="seg" id="wsAcct"><button class="seg-btn active" data-a="personal">Personal</button><button class="seg-btn" data-a="work">Work</button></div>`
      : "") +
    `<button class="btn" id="wsCreateBtn" style="margin-top:6px">${svg("plus")} Crear workspace</button>`;
  let account = "personal";
  if (hasWork) {
    f.querySelectorAll<HTMLElement>("#wsAcct .seg-btn").forEach((b) => {
      b.onclick = () => {
        account = b.dataset.a!;
        f.querySelectorAll(".seg-btn").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
      };
    });
  }
  (document.getElementById("wsCreateBtn") as HTMLElement).onclick = () => {
    const name = (document.getElementById("wsNameInput") as HTMLInputElement).value.trim();
    const cwd = (document.getElementById("wsCwdInput") as HTMLInputElement).value.trim();
    send({ t: "create", name: name || undefined, cwd: cwd || undefined, account });
    selectNewest = true;
    buzz(12);
    closeSheet();
    if (window.innerWidth < 900) toggleDrawer(false);
  };
  document.getElementById("scrim")!.classList.add("show");
  document.getElementById("wsSheet")!.classList.add("open");
}
function doLaunch(opts: any) {
  if (!agentOnline) return;
  buzz(12);
  send({ t: "launch", workspaceId: currentWs, ...opts });
  closeSheet();
}

function toggleDrawer(open: boolean) {
  const d = document.getElementById("drawer"); const sc = document.getElementById("scrim");
  if (!d || !sc) return;
  if (window.innerWidth >= 900) return; // persistent on desktop
  d.classList.toggle("open", open);
  sc.classList.toggle("show", open);
  if (open) buzz();
}

function ensureTerm() {
  if (term) return;
  const host = document.getElementById("xterm");
  if (!host) return;
  const fontSize = window.innerWidth < 600 ? 12 : 13;
  term = new Terminal({ theme: THEME, fontFamily: "'JetBrains Mono','Cascadia Code',ui-monospace,Consolas,monospace", fontSize, cursorBlink: true, scrollback: 5000 });
  fit = new FitAddon();
  term.loadAddon(fit);
  term.open(host);
  try { fit.fit(); } catch {}
  term.onData((d) => { if (currentTerm) send({ t: "input", id: currentTerm, data: d }); });
}

function selectTerminal(id: string | null, fromSnapshot: boolean) {
  const empty = document.getElementById("empty");
  const host = document.getElementById("xterm");
  if (id === currentTerm && fromSnapshot) return;
  currentTerm = id;
  if (!id) {
    if (host) host.style.display = "none";
    document.getElementById("keybar")?.classList.remove("show");
    if (empty) {
      empty.style.display = "grid";
      empty.innerHTML = `<span class="empty-ic">${svg("terminal")}</span><h2>${agentOnline ? "Sin terminales aquí" : "PC desconectado"}</h2><p>${agentOnline ? "Toca el botón + arriba para abrir Claude Code o un shell en este workspace." : "Abre la app en tu PC para conectar."}</p>${agentOnline ? `<button class="btn" id="emptyNew">${svg("plus")} Nuevo terminal</button>` : ""}`;
      const en = document.getElementById("emptyNew"); if (en) en.onclick = openSheet;
    }
    if (!fromSnapshot) renderTabs();
    return;
  }
  if (host) host.style.display = "block";
  if (empty) empty.style.display = "none";
  document.getElementById("keybar")?.classList.add("show");
  ensureTerm();
  term!.clear();
  try { fit?.fit(); } catch {}
  send({ t: "sub", id });
  sendResize();
  if (!fromSnapshot) renderTabs();
}

// ============================ Boot ============================
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}

if (token) startShell();
else renderLogin();

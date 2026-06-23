// Terminal Workspace — remote relay.
//
// A small, single-tenant relay: it pairs ONE authenticated "agent" (your desktop
// app) with browser "clients" (your phone) and forwards messages between them
// verbatim. It never interprets terminal content and stores no secrets in code —
// everything sensitive comes from .env (see .env.example).
//
// Endpoints:
//   POST /api/login          password -> short-lived JWT (rate-limited)
//   GET  /api/health         status (agent online? client count)
//   WS   /agent?token=...    the desktop app (must match PC_AGENT_TOKEN)
//   WS   /client?token=JWT   browsers/PWA (JWT from /api/login)
//   GET  /*                  serves the built web portal from ./public

const fs = require("fs");
const http = require("http");
const path = require("path");
const url = require("url");

// minimal .env loader (no dotenv dependency)
try {
  for (const line of fs.readFileSync(path.join(__dirname, ".env"), "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
} catch (e) {
  /* no .env file — rely on real environment variables */
}

const express = require("express");
const { WebSocketServer } = require("ws");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");

const PORT = process.env.PORT || 3060;
const JWT_SECRET = process.env.JWT_SECRET;
const AGENT_TOKEN = process.env.PC_AGENT_TOKEN;
const PASS_HASH = process.env.ADMIN_PASSWORD_HASH;
if (!JWT_SECRET || !AGENT_TOKEN || !PASS_HASH) {
  console.error("Missing env: set JWT_SECRET, PC_AGENT_TOKEN and ADMIN_PASSWORD_HASH (see .env.example)");
  process.exit(1);
}

const app = express();
app.set("trust proxy", 1); // behind a reverse proxy (nginx)
app.use(express.json({ limit: "64kb" }));

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false });
app.post("/api/login", loginLimiter, async (req, res) => {
  const password = req.body && req.body.password;
  if (typeof password !== "string") return res.status(400).json({ error: "bad_request" });
  const ok = await bcrypt.compare(password, PASS_HASH);
  if (!ok) return res.status(401).json({ error: "invalid_credentials" });
  const token = jwt.sign({ role: "client" }, JWT_SECRET, { expiresIn: "7d" });
  res.json({ token });
});

let agentSocket = null;
const clients = new Set();
app.get("/api/health", (req, res) => res.json({ ok: true, agentOnline: !!agentSocket, clients: clients.size }));

app.use(express.static(path.join(__dirname, "public")));
app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

function broadcast(s) {
  for (const c of clients) if (c.readyState === 1) c.send(s);
}

server.on("upgrade", (req, socket, head) => {
  const parsed = url.parse(req.url, true);
  const pathname = parsed.pathname;
  const token = parsed.query.token;
  if (pathname === "/agent") {
    if (token !== AGENT_TOKEN) { socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, (ws) => {
      if (agentSocket) { try { agentSocket.close(); } catch (e) {} }
      agentSocket = ws;
      broadcast(JSON.stringify({ type: "agent_status", online: true }));
      ws.on("message", (data, isBinary) => { for (const c of clients) if (c.readyState === 1) c.send(data, { binary: isBinary }); });
      ws.on("close", () => { if (agentSocket === ws) agentSocket = null; broadcast(JSON.stringify({ type: "agent_status", online: false })); });
    });
  } else if (pathname === "/client") {
    try { jwt.verify(token, JWT_SECRET); } catch (e) { socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, (ws) => {
      clients.add(ws);
      ws.send(JSON.stringify({ type: "agent_status", online: !!agentSocket }));
      ws.on("message", (data, isBinary) => { if (agentSocket && agentSocket.readyState === 1) agentSocket.send(data, { binary: isBinary }); });
      ws.on("close", () => clients.delete(ws));
    });
  } else {
    socket.destroy();
  }
});

server.listen(PORT, "127.0.0.1", () => console.log("tw-relay listening on 127.0.0.1:" + PORT));

# Relay server

Single-tenant relay that lets you reach your desktop app's terminals from a
browser/phone. It forwards messages between **one agent** (your desktop app) and
browser **clients**, behind TLS + password auth. No secrets live in code — see
`.env.example`.

## Run

```bash
npm install
cp .env.example .env      # then fill in the three secrets (commands in .env.example)
node server.js            # or: pm2 start server.js --name tw-relay
```

Put it behind a TLS reverse proxy — see [`nginx.example.conf`](nginx.example.conf).

## Serve the web portal

Build the portal from the repo root (`npm run build:portal`) and copy
`dist-portal/*` into this folder's `public/`. The relay serves it at `/`.

## Wire up the desktop app

In the repo root `.env`, set `VITE_RELAY_URL=wss://your-domain/agent` and
`VITE_AGENT_TOKEN=` to the **same** value as `PC_AGENT_TOKEN` here, then rebuild
the desktop app (`npm run tauri build`).

> ⚠️ This exposes shell access to your machine. Use a strong password, keep the
> secrets private, serve over TLS, and consider putting it behind a VPN.

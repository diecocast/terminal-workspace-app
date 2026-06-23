import { defineConfig } from "vite";

// Standalone build of the mobile web portal (separate from the Tauri app).
// It talks to the VPS relay over WebSocket and never imports the desktop
// bridge/agent code, so the agent token stays out of this public bundle.
export default defineConfig({
  root: "portal",
  base: "/",
  build: {
    outDir: "../dist-portal",
    emptyOutDir: true,
    target: "esnext",
    minify: "esbuild",
    reportCompressedSize: false,
  },
});

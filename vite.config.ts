import { defineConfig } from "vite";

// Single-threaded WASM. Do not send COOP/COEP: iOS Safari would not get
// SharedArrayBuffer, and this build does not need it.
export default defineConfig({
  server: {
    host: "0.0.0.0",
    port: 5173,
  },
  preview: {
    host: "0.0.0.0",
    port: 4173,
  },
  build: {
    target: "es2022",
  },
});

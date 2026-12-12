import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"

/**
 * `/api` (JSON, the SSE activity stream and booking screenshots) and `/mcp`
 * are served by the Open Seats server on :45454. `OPEN_SEATS_API` overrides
 * the target when the server runs somewhere else.
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname, ["VITE_", "OPEN_SEATS_"])
  const apiTarget = env["OPEN_SEATS_API"] ?? "http://localhost:45454"
  const fixtures = env["VITE_FIXTURES"] === "1"
  const proxy = {
    "/api": { target: apiTarget, changeOrigin: true },
    "/mcp": { target: apiTarget, changeOrigin: true }
  }

  return {
    plugins: [react()],
    define: {
      // A build-time constant, so the fixtures folder is dropped from
      // production bundles instead of being shipped behind a runtime flag.
      __FIXTURES__: JSON.stringify(fixtures)
    },
    server: {
      host: true,
      port: 5173,
      strictPort: true,
      allowedHosts: true,
      proxy
    },
    preview: {
      host: true,
      port: 5173,
      strictPort: true,
      allowedHosts: true,
      proxy
    },
    build: {
      outDir: "dist",
      target: "es2022",
      sourcemap: false
    }
  }
})

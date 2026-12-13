import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname, ["VITE_", "OPEN_SEATS_"])
  const apiTarget = env["OPEN_SEATS_API"] ?? "http://127.0.0.1:45454"
  const fixtures = env["VITE_FIXTURES"] === "1"
  const proxy = {
    "/api": { target: apiTarget, changeOrigin: true },
    "/mcp": { target: apiTarget, changeOrigin: true }
  }

  return {
    plugins: [react(), tailwindcss()],
    define: {
      __FIXTURES__: JSON.stringify(fixtures)
    },
    server: {
      host: "127.0.0.1",
      port: 5173,
      strictPort: true,
      proxy
    },
    preview: {
      host: "127.0.0.1",
      port: 5173,
      strictPort: true,
      proxy
    },
    build: {
      outDir: "dist",
      target: "es2022",
      sourcemap: false
    }
  }
})

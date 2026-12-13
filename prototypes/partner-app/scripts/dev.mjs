// Runs Next.js on :3000 and the OAuth callback listener on :45454 together.
import { spawn } from "node:child_process";

const procs = [
  spawn("node", ["scripts/oauth-callback.mjs"], { stdio: "inherit" }),
  spawn("npx", ["next", "dev", "-p", "3000"], { stdio: "inherit" }),
];
const stop = () => { for (const p of procs) p.kill("SIGINT"); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
for (const p of procs) p.on("exit", (code) => { if (code) stop(); });

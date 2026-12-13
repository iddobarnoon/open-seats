// Bilt's OAuth client "hackathon-connector" only accepts the redirect URI
// http://localhost:45454/callback. This tiny listener receives that redirect
// and forwards the query (code, state) to the Next.js route that holds the
// PKCE verifier and exchanges the code server-side. It stores nothing.
import http from "node:http";

const PORT = 45454;
const APP = process.env.APP_URL || "http://localhost:3000";

http
  .createServer((req, res) => {
    const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
    if (url.pathname !== "/callback") {
      res.writeHead(404).end("not found");
      return;
    }
    res.writeHead(302, { Location: `${APP}/api/auth/bilt/callback${url.search}` }).end();
  })
  .listen(PORT, "127.0.0.1", () => console.log(`[oauth] callback listener on http://localhost:${PORT}/callback -> ${APP}`));

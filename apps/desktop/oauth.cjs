const { createServer } = require("node:http");
const { createHash, randomBytes } = require("node:crypto");
const { once } = require("node:events");
const { shell } = require("electron");

async function signIn(partition, origin, provider, cancel) {
  const signal = AbortSignal.any([cancel, AbortSignal.timeout(600000)]);
  const nonce = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  async function post(body) {
    const response = await partition.fetch(origin + "/desktop/session", {
      signal, method: "POST", redirect: "error", credentials: "include",
      headers: { "content-type": "application/json", "x-inkwrite-desktop": "1" },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error("Sign-in failed");
    return response.json();
  }

  const server = createServer();
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening", { signal });
    const port = server.address().port;
    const { url, state } = await post({ action: "start", provider, port, nonce, challenge });
    if (new URL(url).origin !== "https://api.workos.com") throw new Error("Unexpected sign-in service");
    server.on("request", (request, response) => {
      if (!request.url.startsWith("/")) return response.writeHead(400).end();
      const target = new URL("http://127.0.0.1" + request.url);
      if (request.method !== "GET" || request.headers.host !== "127.0.0.1:" + port ||
          target.pathname !== "/" + nonce) return response.writeHead(404).end();
      const code = target.searchParams.get("code");
      response.writeHead(200, { "content-type": "text/plain", "cache-control": "no-store" });
      response.end("Return to Inkwrite to continue. You can close this tab.");
      server.emit("callback", code);
    });
    const result = once(server, "callback", { signal });
    const [[code]] = await Promise.all([result, shell.openExternal(url)]);
    if (!code) throw new Error("Sign-in cancelled");
    await post({ action: "finish", state, code, verifier });
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

module.exports = { signIn };

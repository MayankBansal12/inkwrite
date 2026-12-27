// Local Fedora preview only. Distributed builds have no service supervisor.
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { connect } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const folder = fileURLToPath(new URL(".", import.meta.url));
const { apps, bun } = JSON.parse(await readFile(join(folder, "preview.json"), "utf8"));

function listening(port) {
  return new Promise(resolve => {
    const socket = connect({ host: "127.0.0.1", port });
    socket.once("connect", () => { socket.destroy(); resolve(true); });
    socket.once("error", () => resolve(false));
    socket.setTimeout(1000, () => { socket.destroy(); resolve(true); });
  });
}

// Reuse the writer's web development session when it's running. Start
// missing services on loopback without passing secrets on the command line.
const children = new Set();
let closed = false;
async function ensure(port, cwd, command, args) {
  if (await listening(port) || closed) return;
  const child = spawn(command, args, {
    cwd: join(apps, cwd), detached: true, stdio: "ignore",
    env: { ...process.env, PORT: String(port), RENDER: undefined, NEXT_TELEMETRY_DISABLED: "1" },
  });
  children.add(child);
  child.once("error", () => {
    console.error("Inkwrite could not start the local " + cwd + " service.");
    children.delete(child);
  });
  child.once("exit", () => children.delete(child));
}
function stopServices() {
  closed = true;
  for (const child of children) {
    if (child.pid) {
      try { process.kill(-child.pid, "SIGTERM"); } catch { /* Already exited. */ }
    }
  }
}

// Local editing never waits for credentials, a network or Next.js.
const editor = spawn(join(folder, "Inkwrite.AppImage"), [], { stdio: "inherit" });
editor.on("error", error => { console.error(error.message); process.exitCode = 1; stopServices(); });
editor.once("exit", code => { process.exitCode = code ?? 1; stopServices(); });
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => editor.kill(signal));
await Promise.all([
  ensure(8000, "server", bun, ["run", "src/index.ts"]),
  ensure(3001, "web", process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", "3001"]),
]);

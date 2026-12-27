// Opt-in user installation for the Fedora development machine.
import { execFileSync } from "node:child_process";
import { chmod, copyFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const read = file => readFile(file, "utf8");
const { version } = JSON.parse(await read(join(root, "package.json")));
const { origin } = JSON.parse(await read(join(root, "build/service.json")));
if (process.platform !== "linux" || origin !== "http://127.0.0.1:3001")
  throw new Error("This installer is for the local Linux preview only.");

const data = process.env.XDG_DATA_HOME || join(homedir(), ".local", "share");
const dir = join(data, "inkwrite-preview");
const launcher = join(data, "applications", "page.inkwrite.desktop");
const previous = await read(launcher).catch(error => { if (error.code !== "ENOENT") throw error; });
if (previous && !previous.includes("X-Inkwrite-Preview=true"))
  throw new Error("An unrelated Inkwrite launcher already exists.");
const bun = execFileSync("which", ["bun"], { encoding: "utf8" }).trim();
const apps = resolve(root, "..");
const image = join(root, "dist", "Inkwrite-" + version + ".AppImage");
await mkdir(dir, { recursive: true, mode: 0o700 });
await mkdir(dirname(launcher), { recursive: true });
const app = join(dir, "Inkwrite.AppImage");
await copyFile(image, app + ".new");
await chmod(app + ".new", 0o755);
await rename(app + ".new", app);
await copyFile(join(root, "build/icons/512x512.png"), join(dir, "inkwrite.png"));
await copyFile(join(root, "preview.mjs"), join(dir, "preview.mjs"));
await writeFile(join(dir, "preview.json"), JSON.stringify({ apps, bun, version }));
const quote = value => '"' + value.replaceAll("%", "%%").replace(/["`$\\]/g, "\\\\$&") + '"';
await writeFile(launcher, `[Desktop Entry]
Type=Application
Name=Inkwrite
Comment=Write, draw and work with Ink
Exec=${quote(process.execPath)} ${quote(join(dir, "preview.mjs"))}
Icon=${join(dir, "inkwrite.png")}
Terminal=false
StartupWMClass=page.inkwrite
Categories=Office;WordProcessor;
X-Inkwrite-Preview=true
`);
execFileSync("desktop-file-validate", [launcher]);
console.log("Installed Inkwrite " + version + " for the current user.");

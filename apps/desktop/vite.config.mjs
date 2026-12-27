import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";
import { defineConfig, loadEnv } from "vite";

export default defineConfig({
  publicDir: false,
  envDir: false,
  resolve: { alias: { "@": resolve("../web/src") } },
  define: {
    "process.env.NEXT_PUBLIC_WORKOS_REDIRECT_URI": "undefined",
    "process.env.NEXT_PUBLIC_API_URL": "undefined",
  },
  build: {
    outDir: "build",
    target: "chrome140",
    rolldownOptions: {
      onwarn(warning, warn) {
        // All modules here run on the client, including React server boundaries.
        if (warning.code !== "MODULE_LEVEL_DIRECTIVE") warn(warning);
      },
    },
  },
  plugins: [{
    name: "inkwrite-assets",
    transform(code, id) {
      if (!id.includes("/@excalidraw/excalidraw/") || !code.includes("ASSETS_FALLBACK_URL")) return;
      // Excalidraw adds a CDN fallback even when EXCALIDRAW_ASSET_PATH is set.
      // Chromium checks every FontFace source against CSP at registration.
      return code.replace(/"ASSETS_FALLBACK_URL",`https:\/\/esm\.sh\/.*?\/dist\/prod\/`/,
        '"ASSETS_FALLBACK_URL",new URL("/excalidraw-assets/",location.href).href');
    },
    async writeBundle() {
      // Only public origins enter the package, never authentication credentials.
      const url = new URL(process.env.INKWRITE_WEB_ORIGIN || "http://127.0.0.1:3001");
      if (url.href !== url.origin + "/" ||
          (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)))) {
        throw new Error("INKWRITE_WEB_ORIGIN must be an HTTPS origin or local development server.");
      }
      const callback = url.protocol === "http:" &&
        loadEnv("development", "../web", "NEXT_PUBLIC_WORKOS_REDIRECT_URI").NEXT_PUBLIC_WORKOS_REDIRECT_URI;
      const shareOrigin = callback && callback.startsWith("https://") ? new URL(callback).origin : url.origin;
      await writeFile("build/service.json", JSON.stringify({ origin: url.origin, shareOrigin }));
      for (const asset of ["inkwrite.svg", "excalidraw-assets"]) {
        await cp("../web/public/" + asset, "build/" + asset, { recursive: true });
      }
      // Small icons are solid, since the dry-ink marks would turn to specks.
      const ink = JSON.parse(await readFile("../web/src/components/ink.json", "utf8"));
      const icon = size => {
        const eyes = ink.eyes[size <= 48 ? "small" : size <= 128 ? "medium" : "large"];
        return Buffer.from(`<svg width="1024" height="1024" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">
          <rect width="1024" height="1024" rx="228" fill="#23265f"/>
          <g transform="translate(237 142) scale(3.52)">
            <path fill="#fbf6ea" fill-rule="evenodd" d="${ink.cut}${size > 48 ? ink.dry : ""}"/>
            <g fill="#23265f">${[eyes.x, eyes.x + eyes.gap].map(x => `<rect x="${x - eyes.width / 2}"
              y="${ink.eyeLine - eyes.height / 2}" width="${eyes.width}" height="${eyes.height}" rx="${eyes.radius}"/>`).join("")}</g>
          </g>
        </svg>`);
      };
      await sharp(icon(1024)).png().toFile("build/icon.png");
      await mkdir("build/icons", { recursive: true });
      for (const size of [16, 24, 32, 48, 64, 128, 256, 512]) {
        await sharp(icon(size)).resize(size, size).png().toFile(`build/icons/${size}x${size}.png`);
      }
    },
  }],
});

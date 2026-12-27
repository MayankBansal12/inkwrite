import { cp } from "node:fs/promises";
import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  envDir: false,
  resolve: { alias: { "@": resolve("../web/src") } },
  define: {
    "process.env.NEXT_PUBLIC_WORKOS_REDIRECT_URI": "true",
    "process.env.NEXT_PUBLIC_API_URL": "undefined",
  },
  build: { target: "chrome109", outDir: "build" },
  plugins: [{
    name: "offline-editor",
    async writeBundle() {
      for (const asset of ["inkwrite.svg", "excalidraw-assets"]) {
        await cp("../web/public/" + asset, "build/" + asset, { recursive: true });
      }
    },
  }],
});

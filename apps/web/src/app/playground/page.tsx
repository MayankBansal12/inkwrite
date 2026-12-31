"use client";

import dynamic from "next/dynamic";

// Next can replace the server fallback while the editor bundle loads.
// Use the same preference on the first paint and in the React fallback.
function savedTheme() {
  try { return JSON.parse(localStorage.getItem("wavmo.appearance") ?? "null")?.theme; }
  catch { return undefined; }
}
const theme = `{const savedLook = (${savedTheme.toString()})();
  if (savedLook) document.currentScript.parentElement.dataset.theme = savedLook;}`;

// Tiptap, local document storage and the canvas run only in the browser.
const Workspace = dynamic(() => import("@/editor/App").then(module => module.App), {
  ssr: false,
  loading: () => <output data-theme={typeof window === "undefined" ? undefined : savedTheme()} className="starting-page" aria-label="Opening document">
    <script>{theme}</script>
    <span className="inkwrite-mark"/><i/><i/>
  </output>,
});

export default function Playground() {
  return <Workspace />;
}

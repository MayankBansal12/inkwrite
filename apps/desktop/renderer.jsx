import "@/app/fonts.css";
import "@/editor/styles.css";
import { createRoot } from "react-dom/client";
import { Reference } from "./Reference";
import { App } from "@/editor/App";

// Set before the lazy canvas module registers its fonts.
window.EXCALIDRAW_ASSET_PATH = new URL("/excalidraw-assets/", location.href).href;
createRoot(document.getElementById("root")).render(location.search === "?reference" ? <Reference/> : <App desktop={window.inkwrite} />);

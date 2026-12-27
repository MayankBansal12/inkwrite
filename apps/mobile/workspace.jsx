import "@/app/fonts.css";
import "@/editor/styles.css";
import { App } from "@/editor/App";
import { EditorLogo } from "@/editor/EditorLogo";
import { PhoneTools } from "@/editor/PhoneTools";
import "./mobile.css";

function Icon({ path }) {
  return <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true">
    <path d={path}/>
  </svg>;
}

function Masthead() {
  return <header className="sky">
    <div><EditorLogo /></div>
    <a href="/docs"><Icon path="M6 18a4 4 0 0 1-.2-8A6.2 6.2 0 0 1 18 9a4.5 4.5 0 0 1 0 9Z" />Cloud</a>
  </header>;
}

const mobile = {
  masthead: <Masthead />,
  tools: editor => <PhoneTools editor={editor} />,
  exportHtml: (name, html) => window.prompt("inkwrite-export", JSON.stringify({ name, html })),
};

export default function Workspace({ready}) { return <App mobile={{...mobile,ready}}/>; }

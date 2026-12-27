import { CodeXml, Copy, Check, CornerDownLeft } from "lucide-react";
import { growthWidget } from "../sample";
import { Node } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { useEffect, useRef, useState } from "react";
import { embedDocument, MAX_EMBED_HEIGHT } from "../render";
import { editSelectedNode, useDebounced, useSource } from "./shared";

// Runs the block's HTML in a sandboxed iframe: scripts run, but it cannot
// reach the editor, the page or its storage. It reports its own height.
export function Embed({ html }: { html: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(120);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source === frame.current?.contentWindow && typeof e.data?.inkwriteEmbedHeight === "number") {
        setHeight(Math.min(e.data.inkwriteEmbedHeight, MAX_EMBED_HEIGHT));
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);
  return <iframe ref={frame} data-example={html===growthWidget?"growth":undefined} title="HTML block" sandbox="allow-scripts" srcDoc={embedDocument(html)} style={{ height }} />;
}

const STARTER = `<div style="font: 15px system-ui; padding: 12px">
  <button onclick="n.textContent = +n.textContent + 1">Clicked <b id="n">0</b> times</button>
</div>`;

function HtmlView({ node, editor, getPos, selected }: NodeViewProps) {
  const html = String(node.attrs.html ?? "");
  const { draft, setDraft, open, finish, conflict, dismiss } = useSource(editor, node, getPos, "html", STARTER);
  const preview = useDebounced(draft ?? html,180);
  const [copied,copy] = useState(false);
  const [error,fail] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(draft===null) return;
    const leave=(e:Event)=>{
      if(!root.current?.contains(e.target as Element)) finish(false);
    };
    document.addEventListener("pointerdown",leave,true);
    document.addEventListener("focusin",leave,true);
    return ()=>{
      document.removeEventListener("pointerdown",leave,true);
      document.removeEventListener("focusin",leave,true);
    };
  });
  return (
    <NodeViewWrapper ref={root} className={`html-node${selected ? " is-selected" : ""}${draft !== null ? " is-editing" : ""}`}>
      <div className="html-label" contentEditable={false} data-drag-handle>
        HTML
      </div>
      <Embed html={preview} />
      {draft === null ? (
        <button type="button" className="block-edit" contentEditable={false} onClick={open}>
          Edit HTML
        </button>
      ) : (
        <div className="html-editor" contentEditable={false}>
          {conflict && <span className="source-conflict" role="alert">
            This block changed elsewhere. Copy your draft before closing.
            <button onClick={dismiss}>Use latest</button>
          </span>}
          <div className="source-tools">
            <CodeXml size={16}/><span>HTML</span>
            <small>{error ? "Select the code to copy" : "Live preview"}</small>
            <button title="Copy HTML" onClick={async()=>{
              try {await navigator.clipboard.writeText(draft); copy(true); setTimeout(()=>copy(false),1600);}
              catch {fail(true);}
            }}>{copied?<Check size={15}/>:<Copy size={15}/>}</button>
            <button title="Back to writing" onClick={()=>finish(true)}><CornerDownLeft size={16}/></button>
          </div>
          <textarea
            autoFocus
            aria-label="HTML source" data-gramm="false" autoCapitalize="off" autoCorrect="off"
            value={draft}
            spellCheck={false}
            rows={Math.min(18, Math.max(4, draft.split("\n").length + 1))}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if(e.key==="Enter" && !e.metaKey && !e.ctrlKey) {
                const el=e.currentTarget;
                const line=el.value.slice(0,el.selectionStart).split("\n").pop() ?? "";
                const indent=(line.match(/^\s*/)?.[0]??"") + (/<[a-z][^>]*>\s*$/i.test(line) ? "  " : "");
                if(indent && document.execCommand("insertText",false,"\n"+indent)) e.preventDefault();
              }
              if (e.key === "Escape" || ((e.metaKey || e.ctrlKey) && e.key === "Enter")) {
                e.preventDefault();
                finish(true);
              }
            }}
          />
          <button className="source-done" onClick={()=>finish(true)}>Done</button>
          <span className="block-hint shortcut-hint">Sandboxed · {navigator.platform.includes("Mac")?"⌘":"Ctrl"} + Enter to write</span>
        </div>
      )}
    </NodeViewWrapper>
  );
}

export const HtmlBlock = Node.create({
  name: "htmlBlock",
  group: "block",
  atom: true,
  draggable: true,
  // The source travels in a data attribute so copy and paste keep the block.
  addAttributes: () => ({
    html: {
      default: "",
      parseHTML: (el) => el.getAttribute("data-html") ?? "",
      renderHTML: (a) => (a.html ? { "data-html": a.html } : {}),
    },
  }),
  parseHTML: () => [{ tag: "figure[data-html-block]" }],
  renderHTML: ({ HTMLAttributes }) => ["figure", { ...HTMLAttributes, "data-html-block": "" }],
  addNodeView: () => ReactNodeViewRenderer(HtmlView),
  addKeyboardShortcuts() {
    return { Enter: () => editSelectedNode(this.editor, "htmlBlock") };
  },
});

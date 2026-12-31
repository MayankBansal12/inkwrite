import { useEffect, useRef, useState, type RefObject } from "react";
import type { Editor as Instance, JSONContent } from "@tiptap/react";
import { PenTool, Sigma, Table2 } from "./icons";
import { ITEMS } from "@/editor/slash";
import { Editor } from "@/editor/Editor";
import { pendingBlocks } from "@/editor/blocks/shared";
import { Arrow } from "./Wordmark";
import { navigating } from "./navigation";
import { docFromText, draftKey, positionAt, slashFirst } from "./draft";
import { starters, type Starter } from "./starters";
import styles from "./turn.module.css";

const noop = () => {};
type Saved = { opened?: string; doc?: JSONContent; text?: string; head?: number; scroll?: number; starter?: Starter };
const blank: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };
// Tiptap considers a table with empty cells empty too. Only a single
// blank paragraph can be replaced by examples or quick inserts.
function isBlank(editor:Instance) {
  const {doc} = editor.state;
  return doc.childCount===1 && doc.firstChild?.type.name==="paragraph" && !doc.firstChild.content.size;
}
function saved(): Saved | null {
  try { return JSON.parse(localStorage.getItem(draftKey) || "null"); } catch { return null; }
}
function preserve(editor: Instance, doc: JSONContent, starter?: Starter, opened?: string) {
  const section = document.getElementById("your-turn");
  const scroll = editor.view.dom.closest(".write-pane")?.scrollTop ?? 0;
  try {
    const text = editor.getText({ blockSeparator: "\n" });
    localStorage.setItem(draftKey, JSON.stringify({ opened, doc, text, head: editor.state.selection.head, scroll, starter }));
    section?.removeAttribute("data-unsaved");
  } catch {
    section?.setAttribute("data-unsaved", "");
  }
}

// A source field gaining focus or a pagehide just after Open can repeat
// the same snapshot. Keep the association with the file we just created.
function saveSnapshot(editor: Instance, doc: JSONContent, starter?: Starter) {
  const previous = saved();
  const opened = JSON.stringify(previous?.doc) === JSON.stringify(doc) ? previous?.opened : undefined;
  preserve(editor, doc, starter, opened);
}

// A canvas can still be exporting its preview when Open or pagehide fires.
// Keep its vectors now. The workspace can regenerate the preview on load.
function checkpoint(editor: Instance) {
  const pending = pendingBlocks(editor);
  if (pending) saveSnapshot(editor, pending);
  return pending;
}

// What the editor opens with: the saved document if the plain field still
// holds its text, otherwise the field's text as paragraphs.
function initialDraft(text: string) {
  const last = saved();
  if (last?.doc?.type === "doc" && last.text === text) {
    return { doc: last.doc, text, head: last.head ?? 1, scroll: last.scroll ?? 0, opened:last.opened };
  }
  return { doc: docFromText(text) as JSONContent, text, head: positionAt(text, text.length), scroll: 0 };
}

// Round 10. The editor mounts unseen beside the plain field (Ending.tsx) while
// the field stays live, focused and typed into. Once the editor exists it takes
// over in one go, inside one frame: the field's latest text and caret, then the
// swap, then focus and any keys the page held (pen.ts). From then on it saves
// the draft itself, on every change.
export function Draft({ field, instance, shown, takeOver }: {
  field: RefObject<HTMLTextAreaElement | null>;
  instance: RefObject<Instance | null>;
  shown: boolean;
  takeOver: () => void;
}) {
  const [draft] = useState(() => initialDraft(field.current?.value ?? window.__pen?.text ?? ""));
  const done = useRef(false);
  // The way to start on the page, and that start as the editor holds it, so
  // any edit (theirs) can be told apart from it (round 11).
  const starter = useRef<Starter | undefined>(undefined);
  const untouched = useRef("");

  useEffect(() => {
    let frame = 0;
    function arrive() {
      const editor = instance.current;
      const pen = window.__pen;
      // Not while a word is being composed in the field.
      if (done.current) return;
      if (!editor || editor.isDestroyed || pen?.composing) {
        frame = requestAnimationFrame(arrive);
        return;
      }
      const plain = field.current;
      const text = plain?.value ?? pen?.text ?? draft.text;
      const focused = !!plain && document.activeElement === plain;
      if (text !== draft.text) editor.commands.setContent(docFromText(text), { emitUpdate: false });
      if (plain) {
        const from = positionAt(text, plain.selectionStart);
        const to = positionAt(text, plain.selectionEnd);
        editor.commands.setTextSelection({ from, to });
      }
      done.current = true;
      // A way to start chosen before the editor was in charge (pen.ts); the
      // field then holds nothing of theirs.
      const chosen = pen?.starter as Starter | undefined;
      if (chosen && starters[chosen]) begin(editor, chosen);
      const keys = pen ? pen.take() : [];
      // Focus moves to the editor if it was in the field, if keys were held,
      // or if the draft was asked for and focus is on nothing editable.
      const where = document.activeElement as HTMLElement | null;
      const elsewhere = !!where && (where.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(where.tagName)) && where !== plain;
      const wanted = focused || keys.length > 0 || (!!pen?.armed && !elsewhere)
        || where?.matches("#your-turn [data-start]");
      takeOver();
      if (wanted) editor.view.focus();
      // "\b" is a held Backspace (pen.ts).
      // biome-ignore lint/suspicious/noControlCharactersInRegex: the pen records Backspace as U+0008.
      for (const run of keys.join("").split(/(\n|\x08)/)) {
        if (run === "\n") editor.commands.splitBlock();
        else if (run === "\b") editor.commands.keyboardShortcut("Backspace");
        else if (run) editor.view.dispatch(editor.view.state.tr.insertText(run));
      }
      judge(editor);
      const doc = editor.getJSON();
      preserve(editor, doc, starter.current, JSON.stringify(doc) === JSON.stringify(draft.doc) ? draft.opened : undefined);
      // takeOver mounts Open synchronously, before the held keys above replay.
      if (pen?.openDraft) {
        pen.openDraft = false;
        document.querySelector<HTMLButtonElement>("#your-turn [data-open-draft]")?.click();
      }
    }
    frame = requestAnimationFrame(arrive);
    return () => cancelAnimationFrame(frame);
  }, [draft, field, instance, takeOver]);

  useEffect(() => {
    if (!shown) return;
    const editor = () => instance.current;
    function focus() {
      const current = editor();
      if (current && !current.isDestroyed) current.view.focus();
    }
    function typeDuringScroll(event: InputEvent) {
      const current = editor();
      if (!navigating() || !current || current.isDestroyed || !event.cancelable ||
          event.isComposing || event.inputType !== "insertText" || !event.data) return;
      const { view } = current;
      if (event.target !== view.dom) return;
      // Native insertion would scroll the caret into view and cancel the
      // smooth jump. Use the same input rules without requesting a scroll.
      event.preventDefault();
      const { from, to } = view.state.selection;
      const text = event.data;
      const insert = () => view.state.tr.insertText(text, from, to);
      if (!view.someProp("handleTextInput", fn => fn(view, from, to, text, insert))) view.dispatch(insert());
    }
    // A way to start, chosen once the editor is in charge (pen.ts sends it).
    function choose(event: Event) {
      const current = editor();
      const name = (event as CustomEvent<Starter | "">).detail;
      if (!current || current.isDestroyed || target?.hasAttribute("data-written")) return;
      if (starter.current === name) return focus();
      if (!name) {
        current.commands.setContent(blank, { emitUpdate: false });
        current.view.dispatch(current.state.tr);
        starter.current = undefined;
      } else if (starters[name]) begin(current, name);
      else return;
      const pane = current.view.dom.closest(".write-pane");
      if (pane) pane.scrollTop = 0;
      current.view.focus();
      judge(current);
      preserve(current, current.getJSON(), starter.current);
    }
    const target = document.getElementById("your-turn");
    if (!target) return;
    target.addEventListener("take-pen", focus);
    target.addEventListener("beforeinput", typeDuringScroll, true);
    target.addEventListener("starter", choose);
    return () => {
      target.removeEventListener("take-pen", focus);
      target.removeEventListener("beforeinput", typeDuringScroll, true);
      target.removeEventListener("starter", choose);
    };
  }, [shown, instance]);

  useEffect(() => {
    const editor = instance.current;
    if (!shown || !editor) return;
    const dom = editor.view.dom;
    function sourceChanged() {
      if (!editor || editor.isDestroyed) return;
      const pending = pendingBlocks(editor);
      if (pending) starter.current = undefined;
      // Also save when the source has been edited back to its original value.
      judge(editor);
      saveSnapshot(editor, pending ?? editor.getJSON(), starter.current);
    }
    function savePending() {
      if (editor && !editor.isDestroyed) checkpoint(editor);
    }
    function onVisibility() {
      if (document.hidden) savePending();
    }
    dom.addEventListener("inkwrite:source-change", sourceChanged);
    window.addEventListener("pagehide", savePending);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      dom.removeEventListener("inkwrite:source-change", sourceChanged);
      window.removeEventListener("pagehide", savePending);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [shown, instance]);

  function begin(editor: Instance, name: Starter) {
    editor.commands.setContent(starters[name], { emitUpdate: false });
    // All three examples end in a paragraph. Put the caret after the last
    // sentence so typing immediately continues the example.
    editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    starter.current = name;
    untouched.current = JSON.stringify(editor.getJSON());
  }
  // The choices step back once the page holds anything the visitor wrote,
  // and return when it is empty again (CSS on the section's marks).
  function judge(editor: Instance) {
    const section = document.getElementById("your-turn");
    if (starter.current && JSON.stringify(editor.getJSON()) !== untouched.current) starter.current = undefined;
    const empty = isBlank(editor);
    const name = empty ? undefined : starter.current;
    if (!section) return;
    if (name) section.dataset.starter = name;
    else delete section.dataset.starter;
    section.toggleAttribute("data-written", !name && !empty);
    for (const b of Array.from(section.querySelectorAll("[data-start]"))) b.setAttribute("aria-pressed", String(b.getAttribute("data-start") === (name ?? "")));
  }

  function insert(title:string) {
    const editor = instance.current;
    if (!editor || !isBlank(editor)) return;
    // Match the slash menu's focus state so Tiptap won't reclaim focus
    // from the new block's source field on the next animation frame.
    editor.view.focus();
    ITEMS.find(item => item.title===title)?.run(editor,editor.state.selection);
  }

  // Unseen, and out of the field's way, until it takes over.
  return <div className="app" aria-hidden={!shown || undefined}
    style={shown ? undefined : { position: "absolute", inset: 0, visibility: "hidden" }}>
    <Editor instance={instance as React.MutableRefObject<Instance | null>} initial={draft.doc} resumeAt={draft} active
      onChange={doc => { const editor = instance.current; if (editor && done.current) { judge(editor); preserve(editor, doc, starter.current); } }} pinned={false} focus={false}
      outline={false} closeOutline={noop} search={false} closeSearch={noop} find={noop} slashFirst={slashFirst}/>
    <fieldset className={styles.tools} aria-label="Insert a block">
      <button type="button" onClick={() => insert("Drawing")}><PenTool size={17}/>Draw</button>
      <button type="button" onClick={() => insert("Math")}><Sigma size={17}/>Math</button>
      <button type="button" onClick={() => insert("Table")}><Table2 size={17}/>Table</button>
    </fieldset>
  </div>;
}

// Keep the draft in DM Sans on Sepia or Dark, at the size and nearest line spacing
// the draft was written in. Only when this browser has no appearance saved;
// an existing preference is never changed.
const appearanceKey = "wavmo.appearance";
const spacings: Record<string, number> = { Tight: 1.4, Normal: 1.7, Loose: 2 };
function keepTheLook(editor: Instance) {
  try {
    if (localStorage.getItem(appearanceKey) !== null) return;
    const style = getComputedStyle(editor.view.dom.querySelector("p") ?? editor.view.dom);
    const size = Math.round(Number.parseFloat(style.fontSize)) || 18;
    const ratio = (Number.parseFloat(style.lineHeight) || size * 1.6) / size;
    const spacing = Object.keys(spacings).reduce((a, b) => Math.abs(spacings[b] - ratio) < Math.abs(spacings[a] - ratio) ? b : a);
    localStorage.setItem(appearanceKey, JSON.stringify({ font: "Sans", size: Math.min(32, Math.max(14, size)), spacing, theme: document.getElementById("top")?.dataset.look === "dusk" ? "Dark" : "Sepia" }));
  } catch { /* Storage off: the app keeps its defaults. */ }
}

export function Open({ instance }: { instance: RefObject<Instance | null> }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const error = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    // Start writing can also trigger this handoff from the hero or footer.
    if (failed) {
      button.current?.focus({ preventScroll: true });
      error.current?.scrollIntoView({ block: "center" });
    }
  }, [failed]);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // The browser can revive this page from its back/forward cache.
    const reset = () => setBusy(false);
    window.addEventListener("pageshow",reset);
    return () => window.removeEventListener("pageshow",reset);
  }, []);
  async function open() {
    const editor = instance.current;
    if (!editor || busy) return;
    setFailed(false);
    setBusy(true);
    try {
      const doc = checkpoint(editor) ?? editor.getJSON();
      keepTheLook(editor);
      const { createFile, load } = await import("@/editor/store");
      const previous = saved();
      const same = previous && JSON.stringify(previous.doc) === JSON.stringify(doc);
      // Reopen the file (including any newer editor changes) on a repeat
      // visit. Editing the landing draft again removes this association.
      const existing = same && previous.opened;
      const id = existing && await load("file:"+existing) ? existing : await createFile(doc);
      sessionStorage.setItem("wavmo.current", id);
      if (same && JSON.stringify(saved()?.doc) === JSON.stringify(doc)) {
        try { localStorage.setItem(draftKey,JSON.stringify({...previous, opened:id})); } catch { /* IndexedDB already holds the document. */ }
      }
      window.location.assign("/playground");
    } catch {
      setBusy(false);
      setFailed(true);
    }
  }
  return <>
    {failed && <p ref={error} className={styles.error} role="alert">
      Couldn’t open your draft. Check your browser’s storage settings and try again, or copy your work before leaving.
    </p>}
    <button ref={button} type="button" data-open-draft="" className={styles.open} disabled={busy} aria-busy={busy} onClick={open}>
      {busy ? "opening…" : "open in inkwrite"} <span><Arrow/></span>
    </button>
  </>;
}

import { dismissSheet } from "./phoneMotion";
import { useRef } from "react";
import { type Editor, useEditorState } from "@tiptap/react";
import { Bold, Italic, ListChecks, Pencil, Plus, Redo2, Undo2, X } from "lucide-react";
import { icons, ITEMS, insertDrawing } from "./slash";
import { syncTextSelection } from "./links";
import { startCaption } from "./blocks/shared";
import "./phone-tools.css";

export function PhoneTools({ editor, status }: { editor: Editor; status?: string }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const active = useEditorState({ editor, selector: ({ editor }) => ({
    bold: editor.isActive("bold"), italic: editor.isActive("italic"), checklist: editor.isActive("taskList"),
    undo: editor.can().undo(), redo: editor.can().redo(),
    restricted: editor.isActive("codeBlock") || editor.isActive("table"),
  }) });
  const mark = () => {
    startCaption(editor.view, true);
    return editor.chain().focus();
  };
  // A toolbar insertion has no slash query to delete. Keep the selected text.
  const caret = () => {
    const pos = editor.state.selection.to;
    if (!editor.state.selection.empty) editor.commands.setTextSelection(pos);
    return { from: pos, to: pos };
  };
  function insert(item: (typeof ITEMS)[number]) {
    sheet.current?.close();
    if (!editor.isDestroyed) item.run(editor, caret());
  }
  return <nav className="pencil" aria-label="Writing tools"
    onPointerDownCapture={() => syncTextSelection(editor)} onMouseDown={event => event.preventDefault()}>
    <button aria-label="Insert block" aria-haspopup="dialog" disabled={active.restricted}
      onClick={() => sheet.current?.showModal()}><Plus/></button>
    <button aria-label="Undo" disabled={!active.undo} onClick={() => editor.chain().focus().undo().run()}><Undo2/></button>
    <button aria-label="Redo" disabled={!active.redo} onClick={() => editor.chain().focus().redo().run()}><Redo2/></button>
    <button aria-label="Bold" aria-pressed={active.bold} onClick={() => mark().toggleBold().run()}><Bold/></button>
    <button aria-label="Italic" aria-pressed={active.italic} onClick={() => mark().toggleItalic().run()}><Italic/></button>
    <button aria-label="Checklist" aria-pressed={active.checklist} disabled={active.restricted}
      onClick={() => mark().toggleTaskList().run()}><ListChecks/></button>
    <button aria-label="Insert drawing" disabled={active.restricted} onClick={() => insertDrawing(editor, caret())}><Pencil/></button>
    {status && <span role="status" data-error={status === "Check draft"}>{status}</span>}
    <dialog ref={sheet} onCancel={e=>{e.preventDefault();dismissSheet(sheet.current);}} aria-label="Insert a block" className="block-sheet"
      onClick={e => { if (e.target === e.currentTarget) dismissSheet(sheet.current); }}>
      <section>
        <header>Insert a block<button aria-label="Close block picker" onClick={() => dismissSheet(sheet.current)}><X/></button></header>
        <div>{ITEMS.map(item => {
          const Icon = icons[item.title];
          return <button key={item.title} onClick={() => insert(item)}><Icon/>{item.title}</button>;
        })}</div>
      </section>
    </dialog>
  </nav>;
}

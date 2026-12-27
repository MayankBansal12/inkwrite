import type { Node as DocNode } from "@tiptap/pm/model";
import { canJoin } from "@tiptap/pm/transform";
import type { Editor, Range } from "@tiptap/core";
import { closeHistory, isHistoryTransaction } from "@tiptap/pm/history";
import { GapCursor } from "@tiptap/pm/gapcursor";
import type { EditorView } from "@tiptap/pm/view";
import { Plugin, PluginKey, TextSelection, NodeSelection, type Transaction } from "@tiptap/pm/state";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

// ProseMirror needs a text selection to store formatting before typing.
// A provisional caption belongs to the caret until the writer adds content.
const caption = new PluginKey<number | null>("caption");

export const captionPlugin = new Plugin<number | null>({
  key: caption,
  state: {
    init: () => null,
    apply(tr, previous) {
      if (tr.getMeta("discardCaption")) return null;
      if (tr.getMeta(caption) != null) return tr.getMeta(caption);
      if (previous == null) return null;
      const pos = tr.mapping.map(previous, -1);
      const node = tr.doc.nodeAt(pos);
      return node?.isTextblock && !node.content.size && tr.doc.resolve(pos).nodeBefore?.type.name === "drawing"
        ? pos : null;
    },
  },
  appendTransaction(transactions, previous, state) {
    // History may resolve a gap bookmark at the start of the next heading.
    // If undo removed the caption in front of that block, restore the gap.
    const { $head } = state.selection;
    if (transactions.some(isHistoryTransaction) && $head.depth === 1 && $head.parentOffset === 0 &&
        previous.doc.childCount === state.doc.childCount + 1) {
      const index = $head.index(0);
      if (state.doc.maybeChild(index - 1)?.type.name === "drawing" &&
          previous.doc.child(index).isTextblock && previous.doc.child(index + 1).eq($head.parent)) {
        return state.tr.setSelection(new GapCursor(state.doc.resolve($head.before())));
      }
    }
    const pos = caption.getState(state);
    if (pos == null || state.selection.head === pos + 1) return null;
    return state.tr.delete(pos, pos + 2).setMeta("addToHistory", false).setMeta("discardCaption", true);
  },
});

export function startCaption(view: EditorView, formatting = false) {
  const pending = caption.getState(view.state);
  if (pending != null && !formatting) {
    // The format-only paragraph was kept out of history. Reinsert it as the
    // first part of typing so undo restores the gap, and redo keeps the marks.
    const { tr, storedMarks, doc } = view.state;
    const empty = doc.nodeAt(pending)!;
    tr.delete(pending, pending + empty.nodeSize);
    tr.setSelection(new GapCursor(tr.doc.resolve(pending)));
    view.dispatch(tr.setMeta("addToHistory", false).setMeta("discardCaption", true).setMeta("preventUpdate", true));
    const insert = closeHistory(view.state.tr).insert(pending, empty);
    insert.setSelection(TextSelection.create(insert.doc, pending + 1));
    view.dispatch(insert.setStoredMarks(storedMarks));
    return;
  }
  const { selection, schema } = view.state;
  if (!(selection instanceof GapCursor) || selection.$from.nodeBefore?.type.name !== "drawing") return;
  const pos = selection.from;
  const tr = view.state.tr.insert(pos, schema.nodes.paragraph.create());
  if (formatting) tr.setMeta(caption, pos).setMeta("preventUpdate", true).setMeta("addToHistory", false);
  view.dispatch(tr.setSelection(TextSelection.create(tr.doc, pos + 1)));
}

// Put the cursor right after a block or inline node so writing can continue.
export function exitAfter(editor: Editor, pos: number) {
  const node = editor.state.doc.nodeAt(pos);
  if (!node) return editor.view.focus();
  const after = pos + node.nodeSize;
  const chain=editor.chain();
  if (!node.isInline && !editor.state.doc.nodeAt(after)?.isTextblock) {
    chain.insertContentAt(after, { type: "paragraph" });
  }
  // The source field is about to unmount. Tiptap’s focus command waits
  // for an animation frame and can drop the first characters after Enter.
  chain.setTextSelection(node.isInline ? after : after + 1).scrollIntoView().run();
  editor.view.focus();
}

// A newly inserted canvas should open only for the writer who inserted it.
// Object identity stays local, even when the transaction is broadcast.
export const newDrawings = new WeakSet<DocNode>();
const newSources = new WeakSet<DocNode>();
const splitParagraphs = new WeakMap<DocNode, [DocNode, DocNode]>();

export function markInsertion(tr: Transaction, step = tr.steps.length - 1) {
  const inserted = tr.docs[step + 1] ?? tr.doc;
  tr.mapping.maps[step]?.forEach((start, end, from, to) => {
    inserted.nodesBetween(from, to, (node, pos) => {
      if (node.type.name === "drawing") newDrawings.add(node);
      else if (["mathBlock", "mathInline", "htmlBlock"].includes(node.type.name)) newSources.add(node);
      else return;
      const before = tr.docs[step]?.resolve(start);
      if (!before || start !== end || !before.parent.isTextblock ||
          !before.parentOffset || before.parentOffset === before.parent.content.size) return;
      const left = inserted.resolve(pos).nodeBefore;
      const right = inserted.resolve(pos + node.nodeSize).nodeAfter;
      if (left?.isTextblock && right?.isTextblock) splitParagraphs.set(node, [left, right]);
    });
  });
}

export function cancelBlock(editor: Editor, pos: number, node: DocNode) {
  const tr = editor.state.tr;
  if (!editor.isEditable || !tr.doc.nodeAt(pos)?.eq(node)) return;
  const split = splitParagraphs.get(node);
  tr.delete(pos, pos + node.nodeSize);
  // Only rejoin our own split if neither half has been edited in the meantime.
  if (split && tr.doc.resolve(pos).nodeBefore?.eq(split[0]) &&
      tr.doc.resolve(pos).nodeAfter?.eq(split[1]) && canJoin(tr.doc,pos)) {
    tr.join(pos);
    tr.setSelection(TextSelection.create(tr.doc,pos-1));
  }
  editor.view.dispatch(tr);
}

// A field or live canvas can contain changes before there are sync steps.
const activeBlocks = new WeakMap<Editor, number>();
export function editingBlock(editor: Editor) { return !!activeBlocks.get(editor); }
export function useBlockActivity(editor: Editor, active: boolean) {
  useLayoutEffect(() => {
    if (!active) return;
    const update = (delta: number) => {
      activeBlocks.set(editor, (activeBlocks.get(editor) ?? 0) + delta);
      window.dispatchEvent(new Event("inkwrite:block"));
    };
    update(1);
    return () => update(-1);
  }, [editor, active]);
}

export function useSource(editor: Editor, node: DocNode, getPos: () => number | undefined,
  key: "html" | "latex", starter: string) {
  const [draft, setDraft] = useState<string | null>(() =>
    editor.isEditable && !node.attrs[key] && newSources.has(node) ? starter : null);
  const base = useRef(node);
  const finished = useRef(false);
  const [conflict, warn] = useState(false);
  useBlockActivity(editor, draft !== null);
  useSourceBackup(editor, getPos, key, conflict ? null : draft);
  const open = () => {
    if (!editor.isEditable || draft !== null) return;
    base.current = node;
    finished.current = false;
    setDraft(String(node.attrs[key] ?? ""));
  };
  useEditRequest(getPos, open);
  const dismiss = () => {
    finished.current = true;
    warn(false);
    setDraft(null);
  };
  const finish = (moveCursor: boolean) => {
    if (finished.current || draft === null) return;
    const pos = getPos();
    if (pos === undefined || editor.isDestroyed) return;
    const value = draft.trim();
    const live = editor.state.doc.nodeAt(pos);
    if (!editor.isEditable || !live?.eq(base.current)) {
      if (value && value !== base.current.attrs[key] && value !== live?.attrs[key]) warn(true);
      else dismiss();
      return;
    }
    dismiss();
    if (!value) {
      cancelBlock(editor, pos, live);
      if (moveCursor) editor.view.focus();
      return;
    }
    if (value !== live.attrs[key]) setBlockAttrs(editor, pos, { [key]: value }, !live.attrs[key]);
    if (moveCursor) exitAfter(editor, pos);
  };
  return { draft, setDraft, open, finish, conflict, dismiss };
}

// A new block starts its own undo step, so undoing it never takes the
// writing just before it along (typing within half a second shares one step).
export function insertBlock(editor: Editor, range: Range, content: Record<string, unknown> | Record<string, unknown>[]) {
  editor.chain().focus().deleteRange(range).run();
  editor
    .chain()
    .command(({ tr }) => (closeHistory(tr), true))
    .insertContent(content)
    .command(({ tr }) => {
      if (!Array.isArray(content)) markInsertion(tr);
      return true;
    })
    .run();
}

// Saves a block's attributes. A block's first save is kept out of the undo
// history, so one Ctrl+Z removes the whole new block instead of leaving an
// empty one behind. Later edits are undone one at a time.
export function setBlockAttrs(editor: Editor, pos: number, attrs: Record<string, unknown>, firstSave: boolean) {
  const node = editor.state.doc.nodeAt(pos);
  if (!node) return;
  const tr = editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...attrs });
  editor.view.dispatch(firstSave ? tr.setMeta("addToHistory", false) : tr);
}

// Enter on a selected block opens its editor.
const EDIT_EVENT = "inkwrite:edit";

export function editSelectedNode(editor: Editor, typeName: string) {
  const { selection } = editor.state;
  if (!(selection instanceof NodeSelection) || selection.node.type.name !== typeName) return false;
  window.dispatchEvent(new CustomEvent(EDIT_EVENT, { detail: selection.from }));
  return true;
}

export function useEditRequest(getPos: () => number | undefined, open: () => void) {
  useEffect(() => {
    const onEdit = (e: Event) => {
      if ((e as CustomEvent<number>).detail === getPos()) open();
    };
    window.addEventListener(EDIT_EVENT, onEdit);
    return () => window.removeEventListener(EDIT_EVENT, onEdit);
  }, [getPos, open]);
}

export function useDebounced<T>(value: T, ms = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

// Attribute changes don't shift positions. Build one undispatched transaction
// per checkpoint so every active block contributes to the same snapshot.
export function checkpointAttrs(event: Event, editor: Editor, pos: number, attrs: Record<string, unknown>) {
  const detail = (event as CustomEvent<{ tr?: Transaction }>).detail;
  const tr = detail.tr ??= editor.state.tr;
  tr.setNodeMarkup(pos, undefined, { ...tr.doc.nodeAt(pos)?.attrs, ...attrs });
}

// Capture an unblurred source edit on reload without adding undo steps
// for each keystroke or changing the editor's selection.
export function useSourceBackup(editor:Editor, getPos:()=>number|undefined, key:"html"|"latex", value:string|null) {
  useEffect(()=>{
    if(value===null) return;
    const save = (event:Event) => {
      const pos=getPos();
      if (editor.isDestroyed || pos==null) return;
      const node=editor.state.doc.nodeAt(pos);
      if(!node || !(key in node.attrs) || node.attrs[key]===value.trim()) return;
      checkpointAttrs(event, editor, pos, { [key]: value.trim() });
    };
    window.addEventListener("inkwrite:checkpoint",save);
    return ()=>window.removeEventListener("inkwrite:checkpoint",save);
  },[editor,getPos,key,value]);
}

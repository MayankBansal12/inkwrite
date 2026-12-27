import { ChangeSet, type TokenEncoder } from "@tiptap/pm/changeset";
import type { Node } from "@tiptap/pm/model";
import { Mapping, ReplaceStep, Step, type Mappable, type StepMap } from "@tiptap/pm/transform";
import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";

export type Entry = FunctionReturnType<typeof api.activity.timeline>["page"][number];
type Page = FunctionReturnType<typeof api.activity.changes>;
export type Passage = { text: string; kind?: "added" | "removed"; group?: string };

// Wire format stays a standard replacement. If another edit wins the
// server version check, never rebase the restore over that unseen edit.
export class RestoreStep extends ReplaceStep {
  override map(mapping: Mappable): RestoreStep | null {
    // History passes an empty mapping for an immediate undo or redo.
    return mapping instanceof Mapping && mapping.from === mapping.to ? this : null;
  }
  override invert(doc: Node): RestoreStep {
    const inverse = super.invert(doc);
    return new RestoreStep(inverse.from, inverse.to, inverse.slice);
  }
}

// Leaf nodes such as equations and drawings can change without changing
// their type. Compare their attributes without serializing media into text.
const tokens: TokenEncoder<number | string | Node> = {
  encodeCharacter: (char) => char,
  encodeNodeStart: (node) => (node.isLeaf ? node : node.type.name),
  encodeNodeEnd: (node) => "/" + node.type.name,
  compareTokens: (a, b) => a === b || (typeof a === "object" && typeof b === "object" && a.sameMarkup(b)),
};

function splitsPair(doc: Node, pos: number) {
  const at = doc.resolve(pos);
  if (!at.textOffset) return false;
  const text = at.parent.child(at.index()).text!;
  const first = text.charCodeAt(at.textOffset - 1),
    second = text.charCodeAt(at.textOffset);
  return first >= 0xd800 && first <= 0xdbff && second >= 0xdc00 && second <= 0xdfff;
}

function passage(doc: Node, from: number, to: number, changed = false) {
  // The diff can match just half a UTF-16 pair. Include the whole character
  // in the highlight and omit both halves from the adjacent unchanged runs.
  if (splitsPair(doc, from)) from += changed ? -1 : 1;
  if (splitsPair(doc, to)) to += changed ? 1 : -1;
  let text = "";
  if (from < to)
    doc.nodesBetween(from, to, (node, pos) => {
      if (node.isBlock && pos >= from && pos > 0 && (node.isTextblock || node.isLeaf)) text += "\n";
      if (node.isText) text += node.text!.slice(Math.max(0, from - pos), to - pos);
      else if (node.isLeaf) {
        const label = (
          { drawing: "Drawing", image: "Image", htmlBlock: "Embed", horizontalRule: "Rule" } as Record<
            string,
            string
          >
        )[node.type.name];
        text +=
          node.type.name === "hardBreak" ? "\n" : "[" + (label || node.attrs.latex || node.type.name) + "]";
      }
    });
  return text;
}

function highlighted(earlier: Node, later: Node, maps: StepMap[], groups: string[]) {
  // The stored maps run backwards. Flip both their order and direction
  // so insertions/deletions read chronologically, including across authors.
  const changes = ChangeSet.create<string>(earlier, undefined, tokens).addSteps(
    later,
    maps.reverse().map((m) => m.invert()),
    groups.reverse(),
  ).changes;
  const parts: Passage[] = [];
  let pos = 0;
  for (const change of changes) {
    if (pos < change.fromB) parts.push({ text: passage(later, pos, change.fromB) });
    let at = change.fromA;
    for (const span of change.deleted) {
      parts.push({ text: passage(earlier, at, at + span.length, true), kind: "removed", group: span.data });
      at += span.length;
    }
    at = change.fromB;
    for (const span of change.inserted) {
      parts.push({ text: passage(later, at, at + span.length, true), kind: "added", group: span.data });
      at += span.length;
    }
    pos = change.toB;
  }
  if (pos < later.content.size) parts.push({ text: passage(later, pos, later.content.size) });
  return parts.filter((p) => p.text);
}

// The editor supplies an immutable, confirmed head. Page only as far back
// as the older end of the comparison. Never restore a partial reconstruction.
export async function review(
  head: Node,
  version: number,
  selected: number,
  compare: number,
  load: (after: number, through: number) => Promise<Page>,
  checkpoint?: (version: number, doc: Node) => void,
) {
  const low = Math.min(selected, compare),
    high = Math.max(selected, compare);
  let doc = head,
    later: Node | undefined = version === high ? head : undefined;
  const maps: StepMap[] = [];
  const groups: string[] = [];
  const contributors = new Set<string>();
  while (version > low) {
    const page = await load(low, version);
    if (!page.length) throw Error("Missing edit history");
    for (const batch of page) {
      if (batch.version !== version || batch.start >= version || batch.start < low)
        throw Error("Non-contiguous history");
      if (later) contributors.add(batch.group);
      for (const raw of JSON.parse(batch.undo)) {
        const step = Step.fromJSON(head.type.schema, raw);
        const result = step.apply(doc);
        if (!result.doc) throw Error("Invalid edit history");
        doc = result.doc;
        if (later) {
          maps.push(step.getMap());
          groups.push(batch.group);
        }
      }
      version = batch.start;
      checkpoint?.(version, doc);
      if (version === high) later = doc;
    }
  }
  if (!later || version !== low) throw Error("Version unavailable");
  doc.check();
  later.check();
  return {
    target: selected === low ? doc : later,
    parts: highlighted(doc, later, maps, groups),
    contributors: [...contributors].reverse(),
    changed: !doc.eq(later),
  };
}

// One replay belongs to one confirmed head. Share in-flight reads between
// seeks and retain a bounded window of structurally shared ProseMirror nodes.
export function replayHistory(head: Node, version: number, load: (through: number) => Promise<Page>) {
  const pages = new Map<number, Promise<Page>>();
  const batches = new Map<number, Page[number]>();
  const checkpoints = new Map<number, Node>();
  async function read(after: number, through: number) {
    if (!batches.has(through)) {
      let pending = pages.get(through);
      if (!pending) {
        pending = load(through);
        pages.set(through, pending);
      }
      const page = await pending.finally(() => pages.delete(through));
      for (const batch of page) batches.set(batch.version, batch);
      if (batches.size > 512) {
        for (const key of batches.keys()) {
          if (batches.size <= 384) break;
          batches.delete(key);
        }
      }
    }
    const result: Page = [];
    while (through > after) {
      const batch = batches.get(through);
      if (!batch || batch.start >= through) break;
      result.push(batch);
      through = batch.start;
    }
    return result;
  }
  return async (selected: number, compare: number, cancelled = () => false) => {
    const high = Math.max(selected, compare);
    let start = version;
    for (const n of checkpoints.keys()) if (n >= high && n < start) start = n;
    // A page can still be useful to another seek after this one is abandoned.
    async function readActive(after: number, through: number) {
      if (cancelled()) throw Error("Seek cancelled");
      const page = await read(after, through);
      if (cancelled()) throw Error("Seek cancelled");
      return page;
    }
    const result = await review(checkpoints.get(start) ?? head, start, selected, compare, readActive, (n, doc) => {
      checkpoints.set(n, doc);
      if (checkpoints.size > 96) checkpoints.delete(checkpoints.keys().next().value!);
    });
    return result;
  };
}

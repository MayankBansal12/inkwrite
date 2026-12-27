import { expect, test, vi } from "vitest";
import { EditorState } from "@tiptap/pm/state";
import { manuscript } from "../convex/manuscript";
import type { Id } from "../convex/_generated/dataModel";
import { replayHistory } from "../src/cloud/history";
import { wordChanges } from "../src/editor/rewindStats";

test("replays share in-flight reads across seeks and keep comparisons chronological", async () => {
  let state = EditorState.create({ schema: manuscript });
  const batches = Array.from("abcdef", (letter, index) => {
    const tr = state.tr.insertText(letter);
    const undo = JSON.stringify([tr.steps[0].invert(state.doc).toJSON()]);
    state = state.apply(tr);
    return { start: index + 1, version: index + 2, group: letter as Id<"editGroups">, undo };
  }).reverse();
  const query = vi.fn(async (through: number) => batches.filter((b) => b.version <= through).slice(0, 3));
  const replay = replayHistory(state.doc, 7, query);
  const [older, newer] = await Promise.all([replay(2, 3), replay(6, 5)]);
  expect(older.target.textContent).toBe("a");
  expect(newer.target.textContent).toBe("abcde");
  expect(older.parts.filter((p) => p.kind === "added").map((p) => p.text)).toEqual(["b"]);
  expect((await replay(1, 7)).target.textContent).toBe("");
  expect((await replay(7, 1)).target.textContent).toBe("abcdef");
  expect(query).toHaveBeenCalledTimes(2);
  await expect(replayHistory(state.doc, 7, async () => batches.slice(1))(6, 4)).rejects.toThrow();

  query.mockClear();
  const seek = replayHistory(state.doc, 7, query);
  let cancelled = false;
  const abandoned = seek(1, 7, () => cancelled);
  const active = seek(6, 5);
  cancelled = true;
  await expect(abandoned).rejects.toThrow("Seek cancelled");
  expect((await active).target.textContent).toBe("abcde");
  expect(query).toHaveBeenCalledTimes(1);
});

test("word deltas count replacements and omit oversized comparisons", () => {
  expect(wordChanges("I wait here.", "I will stay here.")).toEqual({ added: 2, removed: 1 });
  expect(wordChanges("hello", "hello!")).toEqual({ added: 0, removed: 0 });
  expect(wordChanges("", "a".repeat(200001))).toBeUndefined();
});

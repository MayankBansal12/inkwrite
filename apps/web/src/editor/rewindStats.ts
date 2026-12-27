import { diffWords } from "diff";

export function wordCount(text: string) {
  return text.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}

// Avoid a quadratic diff between unrelated manuscripts on the recovery path.
// For those saves the timeline shows the total only, never an invented delta.
export function wordChanges(before: string, after: string) {
  if (before.length + after.length > 200_000) return;
  const diff = diffWords(before, after, { maxEditLength: 500, timeout: 20 });
  if (!diff) return;
  let added = 0,
    removed = 0;
  for (const part of diff) {
    if (part.added) added += wordCount(part.value);
    if (part.removed) removed += wordCount(part.value);
  }
  return { added, removed };
}

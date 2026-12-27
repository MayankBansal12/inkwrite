// Preserve the UTF-16 limits used by input maxLength and ProseMirror positions.
export function truncate(text: string, limit: number) {
  return text.slice(0, limit).replace(/[\uD800-\uDBFF]$/, "");
}

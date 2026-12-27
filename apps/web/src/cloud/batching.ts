import type { AnyExtension } from "@tiptap/core";

const idleMs = 160;
const maxWaitMs = 960;

// Starting a sync in the middle of a burst lets the extension drain new
// keystrokes one request at a time. Prefer a pause, with a fixed deadline for
// continuous typing. Remote updates, rebases and teardown still run immediately.
export function batchUpdates(extension: AnyExtension) {
  const batches = new WeakMap<object, { deadline: number; timer: ReturnType<typeof setTimeout> }>();
  return extension.extend({
    onUpdate(event) {
      const editor = event.editor;
      const batch = batches.get(editor);
      const now = performance.now();
      const deadline = batch?.deadline ?? now + maxWaitMs;
      if (batch && now >= deadline) return; // Let the queued timer run.
      clearTimeout(batch?.timer);
      const sync = this.parent;
      const timer = setTimeout(() => {
        batches.delete(editor);
        if (!editor.isDestroyed) sync?.call(this, event);
      }, Math.min(idleMs, deadline - now));
      batches.set(editor, { deadline, timer });
    },
    onDestroy() {
      clearTimeout(batches.get(this.editor)?.timer);
      batches.delete(this.editor);
      this.parent?.();
    },
  });
}

import type { AnyExtension } from "@tiptap/core";
import { afterEach, expect, test, vi } from "vitest";
import { batchUpdates } from "../src/cloud/batching";

afterEach(() => {
  vi.useRealTimers();
});

function setup() {
  vi.useFakeTimers();
  const editor = {};
  const sync = vi.fn();
  const teardown = vi.fn();
  const hooks = batchUpdates({
    extend: (config: object) => config,
  } as unknown as AnyExtension) as unknown as {
    onUpdate(event: { editor: object }): void;
    onDestroy(): void;
  };
  return {
    sync,
    teardown,
    type: () => hooks.onUpdate.call({ editor, parent: sync }, { editor }),
    destroy: () => hooks.onDestroy.call({ editor, parent: teardown }),
  };
}

test("a short burst syncs once after the last keystroke", () => {
  const { type, sync } = setup();
  for (let i = 0; i < 23; i++) {
    type();
    vi.advanceTimersByTime(30);
  }
  expect(sync).not.toHaveBeenCalled();
  vi.advanceTimersByTime(130);
  expect(sync).toHaveBeenCalledOnce();
});

test("continuous typing has a deadline and teardown cancels the next batch", () => {
  const { type, sync, destroy, teardown } = setup();
  for (let i = 0; i < 10; i++) {
    type();
    vi.advanceTimersByTime(100);
  }
  expect(sync).toHaveBeenCalledOnce();
  type();
  destroy();
  expect(teardown).toHaveBeenCalledOnce();
  vi.runAllTimers();
  expect(sync).toHaveBeenCalledOnce();
});

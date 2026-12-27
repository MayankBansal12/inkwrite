import { useEffect, useRef, type RefObject } from "react";
import { motionAllowed } from "./motion";
import { navigating } from "./navigation";

/**
 * Plays a scene once, the first time it is properly on screen. `prime` sets its
 * first frame while it is still below the fold, so nothing on screen ever jumps;
 * `play` starts it and returns a cancel. With reduced motion, or when the scene
 * is already in view, it simply keeps its finished frame. Any touch, click or
 * key inside the scene stops it first: `finish`, if any, completes the frame.
 */
export function useArrival(root: RefObject<HTMLElement | null>, scene: { prime(): void; play(): () => void; finish?(): void }) {
  const latest = useRef(scene);
  latest.current = scene;
  useEffect(() => {
    const node = root.current!;
    // From here on its controls answer.
    node.dataset.ready = "true";
    if (!motionAllowed() || node.getBoundingClientRect().top < innerHeight) return;
    latest.current.prime();
    let cancel: (() => void) | undefined, over = false;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      // Passing by on the way somewhere else.
      if (navigating()) return take();
      observer.disconnect();
      cancel = latest.current.play();
    }, { threshold: .45 });
    const take = () => {
      if (over) return;
      over = true;
      release();
      latest.current.finish?.();
    };
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const release = () => {
      observer.disconnect();
      cancel?.();
      for (const type of ["pointerdown", "keydown", "focusin"]) node.removeEventListener(type, take, true);
      media.removeEventListener("change", take);
    };
    for (const type of ["pointerdown", "keydown", "focusin"]) node.addEventListener(type, take, true);
    media.addEventListener("change", take);
    observer.observe(node);
    return release;
  }, [root]);
}

/** Counts `set` up to `end`, one step every `ms`, after `wait`. Returns a cancel. */
export function count(end: number, ms: number, wait: number, set: (n: number) => void, done?: () => void) {
  let n = 0;
  let timer = window.setTimeout(function step() {
    set(++n);
    if (n < end) timer = window.setTimeout(step, ms);
    else done?.();
  }, wait);
  return () => clearTimeout(timer);
}

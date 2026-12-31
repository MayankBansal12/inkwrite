import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { navigating } from "./navigation";

// Times are relative to the part of the visit when this card is visible.
// Wake only for actual edits, including individual keystrokes.
export function typing(text: string, start: number, interval: number) {
  return Array.from(text, (_, i) => start + i * interval);
}

export function useDemo(root: RefObject<HTMLElement | null>, cues: number[], duration: number, ready = true) {
  const [frame, setFrame] = useState<number | null>(null);
  const [state, setState] = useState<"playing" | "paused" | "manual" | "still">("still");
  const elapsed = useRef(0);
  const requested = useRef(false);
  const takeOver = useCallback(() => setState("manual"), []);

  useEffect(() => {
    const node = root.current;
    if (!node) return;
    node.dataset.ready = "true";
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      elapsed.current = 0;
      requested.current = false;
      // A change in motion preference must not reset an interrupted edit.
      setState(current => current === "manual" ? current : media.matches ? "still" : "playing");
    };
    sync();
    const take = (event: Event) => {
      const target = event.target as Element;
      if (target.closest("[data-transport]") || node.hasAttribute("data-illustration")) return;
      if (event.type === "pointerdown" && !target.closest("input, button")) return;
      takeOver();
    };
    const events = ["pointerdown", "focusin", "keydown", "click"];
    for (const event of events) node.addEventListener(event, take, true);
    media.addEventListener("change", sync);
    return () => {
      media.removeEventListener("change", sync);
      for (const event of events) node.removeEventListener(event, take, true);
    };
  }, [root, takeOver]);

  useEffect(() => {
    const node = root.current;
    if (!ready || state !== "playing" || !node) return;
    const section = node.closest<HTMLElement>("[data-feature]");
    let visible = false;
    let started: number | undefined;
    let timer: number;
    let paint: number;
    function tick() {
      const now = performance.now();
      elapsed.current += now - (started ?? now);
      elapsed.current %= duration;
      started = now;
      const time = elapsed.current;
      const next = cues.findIndex(t => t > time);
      setFrame(next < 0 ? cues.length : next);
      // Sync fast strokes to the screen. Sleep during holds between edits.
      const delay = (cues[next] ?? duration) - time;
      if (delay <= 24) paint = requestAnimationFrame(tick);
      else timer = window.setTimeout(tick, Math.ceil(delay));
    }
    function pause() {
      clearTimeout(timer);
      cancelAnimationFrame(paint);
      if (started !== undefined) elapsed.current += performance.now() - started;
      started = undefined;
    }
    function update() {
      const active = visible && (requested.current || section?.dataset.feature !== "dim") && !document.hidden && !navigating();
      node?.toggleAttribute("data-running", active);
      if (!active) pause();
      else if (started === undefined) tick();
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= .28;
      if (!entry.isIntersecting) requested.current = false;
      update();
    }, {threshold: [0, .28]});
    observer.observe(node);
    const focus = new MutationObserver(update);
    if (section) focus.observe(section, {attributeFilter:["data-feature"]});
    document.addEventListener("visibilitychange", update);
    window.addEventListener("navigation-settled", update);
    return () => {
      pause();
      node.removeAttribute("data-running");
      observer.disconnect();
      focus.disconnect();
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("navigation-settled", update);
    };
  }, [root, cues, duration, state, ready]);

  const toggle = () => {
    if (state === "playing") setState("paused");
    else {
      // An explicit Play should work even at the edge of the viewport.
      requested.current = true;
      const card = root.current;
      if (card) {
        const { bottom, height } = card.getBoundingClientRect();
        // The button sits below the card and can still be visible when the
        // entire demo is above the viewport. Bring it back on request only.
        if (bottom < height * .28) card.scrollIntoView({ block: "center" });
      }
      if (state !== "paused") {
        elapsed.current = 0;
        setFrame(0);
      }
      setState("playing");
    }
  };
  return { state, toggle, takeOver, time: frame === null || state === "still" ? null : (cues[frame - 1] ?? 0) };
}

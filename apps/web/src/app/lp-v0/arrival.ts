import { useEffect, useRef, useState, type RefObject } from "react";
import { navigating } from "./navigation";

// Times are relative to the part of the visit when this card is visible.
// Wake only for actual edits, including individual keystrokes.
export function typing(text: string, start: number, interval: number) {
  return Array.from(text, (_, i) => start + i * interval);
}

export function useDemo(root: RefObject<HTMLElement | null>, cues: number[], duration: number, decision?: number) {
  const [frame, setFrame] = useState<number | null>(null);
  const [state, setState] = useState<"playing" | "paused" | "manual" | "still" | "waiting" | "done">("still");
  const elapsed = useRef(0);
  const watching = useRef(false);

  useEffect(() => {
    const node = root.current;
    if (!node) return;
    node.dataset.ready = "true";
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      elapsed.current = 0;
      watching.current = false;
      // A change in motion preference must not reset an interrupted edit.
      setState(current => current === "manual" ? current : media.matches ? "still" : "playing");
    };
    sync();
    const take = (event: Event) => {
      const target = event.target as Element;
      if (target.closest("[data-transport]") || node.hasAttribute("data-illustration")) return;
      if (event.type === "pointerdown" && !target.closest("input, button")) return;
      setState("manual");
    };
    const events = ["pointerdown", "focusin", "keydown", "click"];
    for (const event of events) node.addEventListener(event, take, true);
    media.addEventListener("change", sync);
    return () => {
      media.removeEventListener("change", sync);
      for (const event of events) node.removeEventListener(event, take, true);
    };
  }, [root]);

  useEffect(() => {
    const node = root.current;
    if (state !== "playing" || !node) return;
    const section = node.closest<HTMLElement>("[data-feature]");
    let visible = false;
    let started: number | undefined;
    let timer: number;
    let paint: number;
    function tick() {
      const now = performance.now();
      elapsed.current += now - (started ?? now);
      // Keep the decision on screen until the reader acts or requests the ending.
      if (decision && !watching.current && elapsed.current >= decision) {
        elapsed.current = decision;
        started = undefined;
        setFrame(cues.indexOf(decision) + 1);
        setState("waiting");
        return;
      }
      if (decision && elapsed.current >= duration) {
        started = undefined;
        setFrame(cues.length);
        setState("done");
        return;
      }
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
      const active = visible && section?.dataset.feature !== "dim" && !document.hidden && !navigating();
      node?.toggleAttribute("data-running", active);
      if (!active) pause();
      else if (started === undefined) tick();
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= .28;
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
  }, [root, cues, duration, state, decision]);

  const reset = () => {
    watching.current = false;
    elapsed.current = 0;
    setFrame(0);
    setState(matchMedia("(prefers-reduced-motion: reduce)").matches ? "still" : "playing");
  };
  const toggle = () => {
    if (state === "playing") setState("paused");
    else {
      if (state === "waiting") watching.current = true;
      else if (state !== "paused") {
        watching.current = false;
        elapsed.current = 0;
        setFrame(0);
      }
      setState("playing");
    }
  };
  return { state, toggle, reset, time: frame === null || state === "still" ? null : (cues[frame - 1] ?? 0) };
}

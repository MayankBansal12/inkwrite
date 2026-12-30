"use client";

import { useEffect } from "react";
import { motionAllowed } from "./motion";

// Each section's heading, then its body, then its card fade and rise 12 px,
// once, the first time they come into view. Only things still below the fold
// at hydration wait, so nothing already on screen ever blinks out, and a slow
// script load leaves the page exactly as rendered.
const SECTIONS = "main > section[id]:not([data-feature])";
const STAGGER = 40;
const LENGTH = 380;

// Watch the unscaled sections, so animating the contents cannot move the
// trigger. A thin band just below centre accounts for the sticky header.
// This also works for cards taller than the screen and changes in their height.
function followFeatures() {
  const sections = document.querySelectorAll<HTMLElement>("main > [data-feature]");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let observer: IntersectionObserver | undefined;
  function observe() {
    observer?.disconnect();
    if (reduce.matches) {
      sections.forEach(section => { section.dataset.feature = ""; });
      return;
    }
    const top = Math.round(innerHeight / 2) + 32;
    observer = new IntersectionObserver(entries => {
      for (const {target, isIntersecting} of entries) {
        (target as HTMLElement).dataset.feature = isIntersecting ? "active" : "dim";
      }
    }, { rootMargin: `-${top}px 0px ${top + 1 - innerHeight}px` });
    for (const section of sections) observer.observe(section);
  }
  observe();
  window.addEventListener("resize", observe);
  reduce.addEventListener("change", observe);
  return () => {
    window.removeEventListener("resize", observe);
    reduce.removeEventListener("change", observe);
    observer?.disconnect();
    sections.forEach(section => { section.dataset.feature = ""; });
  };
}

export function Entrances() {
  useEffect(followFeatures, []);
  useEffect(() => {
    if (!motionAllowed()) return;
    const waiting: HTMLElement[] = [];
    for (const section of document.querySelectorAll<HTMLElement>(SECTIONS)) {
      for (const child of Array.from(section.children) as HTMLElement[]) {
        if (child.hasAttribute("data-ambient")) continue;
        if (child.getBoundingClientRect().top <= innerHeight) continue;
        child.dataset.enter = "wait";
        child.dataset.motion = "entrance";
        waiting.push(child);
      }
    }
    const timers: number[] = [];
    function settle(node: HTMLElement) {
      delete node.dataset.enter;
      node.style.removeProperty("--stagger");
      // Keep data-motion: the tracker allows the entrance only on these.
    }
    const observer = new IntersectionObserver(entries => {
      const arriving = entries.filter(e => e.isIntersecting).map(e => e.target as HTMLElement)
        .sort((a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
      arriving.forEach((node, i) => {
        observer.unobserve(node);
        const delay = Math.min(i, 2) * STAGGER;
        node.style.setProperty("--stagger", `${delay}ms`);
        node.dataset.enter = "go";
        timers.push(window.setTimeout(() => settle(node), LENGTH + delay + 80));
      });
    }, { rootMargin: "200px 0px" });
    for (const node of waiting) observer.observe(node);
    // If someone switches motion off mid-visit, show everything at once.
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => { if (media.matches) waiting.forEach(settle); };
    media.addEventListener("change", stop);
    return () => {
      observer.disconnect();
      timers.forEach(clearTimeout);
      media.removeEventListener("change", stop);
    };
  }, []);
  return null;
}

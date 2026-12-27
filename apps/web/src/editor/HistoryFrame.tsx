import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { previewShell } from "./historyPreview";

// Keep the sandbox and its fonts alive. Only the inert article changes on a seek.
export function HistoryFrame({
  frame,
  theme,
  cloud,
  html,
  highlight,
  dragging,
  close,
  displayed,
}: {
  frame: RefObject<HTMLIFrameElement | null>;
  theme: string;
  cloud?: boolean;
  html: string;
  highlight?: number;
  dragging: boolean;
  close: () => void;
  displayed: () => void;
}) {
  const shell = useMemo(() => previewShell(theme, cloud), [theme, cloud]);
  const [content, setContent] = useState<Document>();
  const dragTop = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    if (dragging) dragTop.current = content?.scrollingElement?.scrollTop;
  }, [content, dragging]);

  useLayoutEffect(() => {
    if (!content || content !== frame.current?.contentDocument) return;
    const top = dragTop.current ?? content.scrollingElement?.scrollTop ?? 0;
    content.body.innerHTML = html;
    content.querySelectorAll("a").forEach((a) => a.removeAttribute("href"));
    if (highlight != null) content.querySelector(".doc")?.children[highlight]?.classList.add("changed");
    content.scrollingElement?.scrollTo(0, top);
  }, [content, frame, html, highlight]);

  useLayoutEffect(() => {
    if (!content || content !== frame.current?.contentDocument) return;
    displayed();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    content.addEventListener("keydown", onKey);
    return () => content.removeEventListener("keydown", onKey);
  }, [content, frame, displayed, close]);

  useLayoutEffect(() => {
    if (!content || dragging) return;
    dragTop.current = undefined;
    const block = content.querySelector(".changed");
    if (!block) return;
    const { top, bottom } = block.getBoundingClientRect();
    if (bottom <= 0 || top >= content.documentElement.clientHeight) block.scrollIntoView({ block: "center" });
  }, [content, html, highlight, dragging]);

  return (
    <iframe
      title="Read-only preview"
      ref={frame}
      sandbox="allow-same-origin"
      srcDoc={shell}
      onLoad={(e) => {
        const doc = e.currentTarget.contentDocument;
        if (doc?.URL === "about:srcdoc") setContent(doc);
      }}
    />
  );
}

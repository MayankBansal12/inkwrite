"use client";

import { useRef, useState } from "react";
import { ArrowUp, RotateCcw, Undo2, X } from "lucide-react";
import { ReviewControls } from "@/editor/ReviewControls";
import "@/editor/workspace.css";
import "@/editor/conversation.css";
import { useProductTheme } from "./useProductTheme";
import { Ink } from "@/components/Ink";
import { useDemo, typing } from "./arrival";
import { Playback } from "./Playback";
import styles from "./product.module.css";

// Two of Ink's suggestions, shown in the writing as the editor's own review shows
// them (editor/Review.tsx). Each is applied or rejected by the visitor.
const changes = [
  { was: "Due to the fact that", now: "Because" },
  { was: "Maybe it", now: "It" },
];
type Choice = "applied" | "rejected" | null;
const undecided: Choice[] = [null, null];

function outcome([shorter, maybe]: Choice[]) {
  if (shorter === "applied") return maybe === "applied" ? "Both changes are in." : "Shorter, and you kept your \"Maybe\".";
  return maybe === "applied" ? "One change is in." : "Kept just as you wrote it.";
}

const request = "Can you tighten the conclusion?";
const reply = "I shortened the opening and made the last sentence more direct.";
const cues = [...typing(request, 250, 42), 1660, ...typing(reply, 2100, 21), 4750, 5200, 5600, 6550, 7500, 8420].sort((a,b) => a-b);

export function AskInk() {
  const root = useRef<HTMLDivElement>(null);
  const theme = useProductTheme();
  const bar = useRef<HTMLElement>(null);
  const [expanded,expand] = useState(false);
  const composer = useRef<HTMLTextAreaElement>(null);
  const [refined, setRefined] = useState(false);
  const [mode,setMode] = useState<"Proposed" | "Original">("Proposed");
  const [chat,setChat] = useState<boolean>();
  const [review, setReview] = useState<{choices: Choice[]; past: Choice[][]; active: number}>();
  const demo = useDemo(root, cues, 9400, 5200);
  const clock = demo.state === "manual" ? 5200 : demo.time ?? 5200;
  const shown = clock < 4750 ? 0 : 2;
  const prompt = request.slice(0, Math.max(0, 1 + Math.floor((clock-250)/42)));
  const response = reply.slice(0, Math.max(0, 1 + Math.floor((clock-2100)/21)));
  // Taking over mid-playback keeps the visible decisions, including Undo.
  const played = demo.time ?? 0;
  const accepted: Choice[] = ["applied", null];
  const complete: Choice[] = ["applied", "rejected"];
  const {choices, past, active} = review ?? (
    played < 6550 ? {choices:undecided, past:[], active:0}
      : played < 8420 ? {choices:accepted, past:[undecided], active:1}
      : {choices:complete, past:[undecided,accepted], active:-1}
  );
  const jump = (index:number) => setReview(current => {
    const state = current ?? {choices,past,active};
    const pending = changes.flatMap((_,i) => state.choices[i] ? [] : [i]);
    return {...state,active:pending[index]};
  });
  const open = changes.flatMap((_, i) => choices[i] ? [] : [i]);

  function settle(next: Choice[]) {
    setReview({choices:next, past:[...past, choices], active:next.indexOf(null)});
    // The button just pressed may be gone; keep the keyboard in the bar.
    bar.current?.focus({ preventScroll: true });
  }
  function finish(accept:boolean,index?:number) {
    settle(choices.map((choice,i) => choice ?? (index===undefined || open[index]===i ? (accept ? "applied" : "rejected") : null)));
    setMode("Proposed");
  }
  function undo() {
    setRefined(false);
    const before = past[past.length - 1];
    setReview({choices:before, past:past.slice(0,-1), active:before.indexOf(null)});
    setMode("Proposed");
    bar.current?.focus({ preventScroll: true });
    return 0;
  }

  function refine() {
    setChat(true);
    requestAnimationFrame(() => composer.current?.focus({preventScroll:true}));
  }
  function keepMaybe() {
    setRefined(true);
    setMode("Proposed");
    setChat(undefined);
    settle([choices[0],"rejected"]);
  }
  function startOver() {
    setRefined(false);
    expand(false);
    setReview({choices:undecided, past:[], active:0});
    bar.current?.focus({ preventScroll: true });
  }

  function change(i: number) {
    const { was, now } = changes[i];
    if (choices[i]) return <span className={styles.kept}>{choices[i] === "applied" ? now : was}</span>;
    if (i >= shown) return was;
    const current = active===i ? " ai-current" : "";
    return <button type="button" className={styles.change} aria-pressed={active===i} onClick={() => {
      jump(open.indexOf(i)); expand(true); bar.current?.focus({preventScroll:true});
    }}>
      {mode==="Original" ? <span className={"ai-original"+current}>{was}</span> : <>
        <span className={"ai-removed"+current}>{was}</span><span className={"ai-added"+current}>{now}</span>
      </>}
    </button>;
  }

  const { was, now } = changes[active] ?? changes[0];
  return <div ref={root} id="ask-ink-player" suppressHydrationWarning className={styles.frame} data-theme={theme}>
    <div className={styles.workspace} data-chat={chat} data-question={shown===0}>
      <div className={styles.writer}>
        <div className={styles.bar}>
          <button type="button" className="cloud-button" onClick={() => setChat(chat===undefined ? matchMedia("(max-width:900px)").matches : !chat)}><Ink size={18}/>Ask Ink</button>
          <span>Sound check</span>
        </div>
        <div className="review-slot">
          {shown>0 && (open.length ? <ReviewControls bar={bar} active={{text:was,replacement:now}} busy={false}
            index={open.indexOf(active)} count={open.length} firstDraft={false} mode={mode} setMode={setMode}
            expanded={expanded || (demo.state==="playing" && clock>=5600)} expand={expand} jump={jump} finish={finish}
            refine={refine} undoDecision={past.length ? undo : undefined}/> :
            <section className={styles.result} tabIndex={-1} ref={bar}>
              <output>{outcome(choices)}</output>
              <button type="button" className="cloud-button" onClick={undo}><Undo2 size={15}/>Undo</button>
              <button type="button" className="cloud-button" onClick={startOver}><RotateCcw size={15}/>Start over</button>
            </section>)}
        </div>
        <article className={`prose ${styles.draft}`}>
          <h3>Sound check</h3>
          <p>In the empty hall, a clap lingered for 2.4 seconds. With a full house, it lasted 1.2 seconds.</p>
          <p>{change(0)} the hall was full, the echo faded faster. {change(1)} was the winter coats.</p>
        </article>
      </div>
      <aside className="desk-chat" aria-label="Ink conversation">
        <header><Ink size={20}/>Ink <span>Guided demo</span>
          <button type="button" className="bare-icon" aria-label="Close Ink" onClick={() => setChat(false)}><X size={17}/></button>
        </header>
        <div className="chat-thread">
          <div className="chat-turn">
            {prompt && <div className="question">{prompt}</div>}
            {clock>=1660 && <div className="reply">
              <Ink size={20}/><div className="suggestion-summary">{refined ? "I kept “Maybe” in the last sentence." : response || "•••"}</div>
              {shown===2 && <span className="suggestion-label">{open.length ? "Suggested changes · "+open.length+(open.length===1 ? " change" : " changes") : "Review complete"}</span>}
            </div>}
          </div>
        </div>
        {shown===2 && !choices[1] && <div className="chat-compose">
          <textarea ref={composer} rows={1} aria-label="Sample follow-up" readOnly value="Keep the uncertainty."
            onKeyDown={e=>{if(e.key==="Enter") { e.preventDefault(); keepMaybe(); }}}/>
          <div><small>Try this reply</small><button type="button" className="send" aria-label="Send sample reply" onClick={keepMaybe}><ArrowUp size={18}/></button></div>
        </div>}
        <button type="button" className={styles.back} onClick={() => setChat(false)}>Back to document</button>
      </aside>
    </div>
    <Playback demo={demo} name="Ask Ink"/>
  </div>;
}

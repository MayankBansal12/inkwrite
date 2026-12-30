import type { RefObject } from "react";
import { Ink } from "@/components/Ink";
import { Check, CheckCheck, ChevronDown, ChevronUp, Eye, MessageSquare, Undo2, X } from "lucide-react";
import "./review.css";

type Mode = "Original" | "Proposed";

const defaultIcons = { Check, CheckCheck, ChevronDown, ChevronUp, Eye, MessageSquare, Undo2, X };

export function ReviewControls({
  bar, active, busy, index, count, firstDraft, mode, setMode, expanded, expand, jump, finish, refine, undoDecision,
  icons: { Check, CheckCheck, ChevronDown, ChevronUp, Eye, MessageSquare, Undo2, X } = defaultIcons,
}: {
  icons?: Record<keyof typeof defaultIcons, React.ComponentType<{ size: number }>>;
  bar: RefObject<HTMLElement | null>;
  active: {text:string; replacement:string};
  busy: boolean;
  index: number;
  count: number;
  firstDraft: boolean;
  mode: Mode;
  setMode: (mode: Mode) => void;
  expanded: boolean;
  expand: (expanded: boolean) => void;
  jump: (index: number) => void;
  finish: (accept: boolean, index?: number) => void;
  refine: () => void;
  undoDecision?: () => number;
}) {
  const undoButton=undoDecision && <button type="button" className="undo-decision" title="Undo decision" aria-label="Undo decision"
    disabled={busy} onClick={()=>jump(undoDecision())}><Undo2 size={15}/></button>;
  return <section ref={bar} className="review-bar" tabIndex={-1} aria-label="Review suggestion" onKeyDown={event=>{
    if(event.nativeEvent.isComposing) return;
    if(undoDecision && !event.shiftKey && (event.ctrlKey || event.metaKey) && event.key.toLowerCase()==="z") {
      event.preventDefault();
      event.stopPropagation();
      if(!busy) jump(undoDecision());
      return;
    }
    const accept=(event.metaKey || event.ctrlKey) && event.key==="Enter";
    if(!accept && event.key!=="Escape") return;
    event.preventDefault();
    event.stopPropagation();
    finish(accept);
  }}>
    <output className="review-announcement" aria-live="polite" aria-atomic="true">
      Change {index+1} of {count}. {active.text && "Remove “"+active.text+"”. "}{active.replacement && "Insert “"+active.replacement+"”."}
    </output>
    {!firstDraft && <button type="button" className="review-compare" aria-pressed={mode==="Original"}
      title={mode==="Proposed"?"Show original":"Show suggestion"} aria-label={mode==="Proposed"?"Show original":"Show suggestion"}
      onClick={()=>setMode(mode==="Proposed"?"Original":"Proposed")}>
      {mode==="Proposed"?<Eye size={16}/>:<Ink size={16}/>}
    </button>}
    {count>1 && <button type="button" className="review-count" aria-label="Review individual changes" aria-expanded={expanded}
      onClick={()=>expand(!expanded)}>{index+1}/{count}{expanded?<ChevronUp size={13}/>:<ChevronDown size={13}/>}</button>}
    {count>1 && <div className={expanded?"review-nav expanded":"review-nav"}>
      <button type="button" title="Previous change" aria-label="Previous change" onClick={()=>jump((index+count-1)%count)}><ChevronUp size={16}/></button>
      <span aria-live="polite">{index+1} / {count}</span>
      <button type="button" title="Next change" aria-label="Next change" onClick={()=>jump((index+1)%count)}><ChevronDown size={16}/></button>
      <button type="button" disabled={busy} className="reject-one" title="Reject change" aria-label="Reject change" onClick={()=>finish(false,index)}><X size={16}/><span>Reject</span></button>
      <button type="button" disabled={busy} className="apply-one" title="Apply change" aria-label="Apply change" onClick={()=>finish(true,index)}><Check size={16}/><span>Apply</span></button>
      {undoButton}
    </div>}
    {count===1 && undoButton}
    <div className="review-actions">
      <button type="button" className="mobile-refine" aria-label="Refine" title="Refine" onClick={refine}><MessageSquare size={15}/></button>
      <button type="button" disabled={busy} title={count>1?"Discard all (Esc)":"Discard (Esc)"} aria-label={count>1?"Discard all":"Discard"}
        aria-keyshortcuts="Escape" onClick={()=>finish(false)}>
        <X size={16}/><span>{count>1?"Discard all":"Discard"}</span>
      </button>
      <button type="button" disabled={busy} title={count>1?"Accept all (Ctrl or ⌘ + Enter)":"Accept (Ctrl or ⌘ + Enter)"} aria-label={count>1?"Accept all":"Accept"}
        aria-keyshortcuts="Control+Enter Meta+Enter" onClick={()=>finish(true)}>
        {count>1?<CheckCheck size={16}/>:<Check size={15}/>}<span>{count>1?"Accept all":"Accept"}</span>
      </button>
    </div>
  </section>;
}

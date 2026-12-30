// Gate incidental players during jumps, even when a second link interrupts.
let travelling = false;
let cancel: (()=>void) | undefined;
export const navigating = () => travelling;

export function goTo(id:string) {
  const destination=document.getElementById(id==="how-it-feels"?"diagram-player":id);
  if(!destination) return;
  const player=destination.matches("[data-id]")?destination:destination.querySelector<HTMLElement>("[data-id]");
  const target=player??destination;
  cancel?.();
  travelling=true;
  let settle=0;
  cancel=()=>{
    window.clearTimeout(settle);
    window.removeEventListener("scroll",arm);
    travelling=false;
  };
  function finish() {
    cancel?.();
    window.dispatchEvent(new Event("navigation-settled"));
  }
  function arm() {
    window.clearTimeout(settle);
    settle=window.setTimeout(finish,120);
  }
  window.addEventListener("scroll",arm,{passive:true});
  if (player) {
    const box=player.getBoundingClientRect();
    const offset=box.height<=innerHeight?(innerHeight-box.height)/2:96;
    window.scrollTo({top:scrollY+box.top-offset,behavior:"instant"});
  } else {
    // Give the draft the first key in the same gesture that starts the scroll.
    if(id==="your-turn")target.dispatchEvent(new Event("take-pen"));
    const smooth=id==="your-turn" && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({block:"start", behavior:smooth?"smooth":"instant"});
  }
  arm();
}

// Start with the first page paint (pen.ts), so a direction change while the
// header chunk loads counts too. React adopts the same listener on mount.
export function followScroll() {
  const header = document.querySelector<HTMLElement & { stopFollowing?: () => void }>("#top > header");
  const start = document.querySelector('section[aria-labelledby="name"] a[href^="/playground"]');
  if (!header || !start) return;
  if (header.stopFollowing) return header.stopFollowing;

  // Clamp elastic overscroll and ignore a few pixels of trackpad rebound.
  const page = document.getElementById("top");
  const position = () => {
    const end = document.documentElement.scrollHeight - innerHeight;
    // The day edition starts on paper and ends in indigo. Switch the canvas
    // before reaching the coast, while it is still covered by the artwork.
    page?.toggleAttribute("data-near-footer", scrollY > 0 && end - scrollY < innerHeight);
    return Math.max(0, Math.min(scrollY, end));
  };
  let last = position();
  let rise = 0;
  const show = (visible: boolean) => {
    if (header.inert === !visible) return;
    header.inert = !visible;
    header.dataset.shown = String(visible);
  };
  const scroll = () => {
    const y = position();
    const delta = last - y;
    last = y;
    if (!delta) return;
    if (delta < 0 || start.getBoundingClientRect().bottom > 0) {
      rise = 0;
      show(false);
    } else {
      rise += delta;
      if (rise >= 6) show(true);
    }
  };
  const resize = () => {
    last = position();
    rise = 0;
    if (start.getBoundingClientRect().bottom > 0) show(false);
  };
  window.addEventListener("scroll", scroll, { passive: true });
  window.addEventListener("resize", resize);
  header.stopFollowing = () => {
    window.removeEventListener("scroll", scroll);
    window.removeEventListener("resize", resize);
    delete header.stopFollowing;
  };
  return header.stopFollowing;
}

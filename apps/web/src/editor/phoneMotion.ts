// Dismissals may come from touch, Escape or Android Back. Keep one exit
// in flight and leave the same element available to React until it ends.
export function leaveSheet(panel: HTMLElement | null, done: () => void) {
  if (!panel || !panel.closest("[data-ink-phone]") || !panel.animate ||
      matchMedia("(prefers-reduced-motion: reduce)").matches) return done();
  if (panel.dataset.leaving) return;
  panel.dataset.leaving = "true";
  const exit = panel.animate([{ transform:"translateY(0)", opacity:1 },
    { transform:"translateY(32px)", opacity:0 }], { duration:145, easing:"cubic-bezier(.4,0,1,1)" });
  const finish = () => {
    delete panel.dataset.leaving;
    if (panel.isConnected) done();
  };
  exit.finished.then(finish,finish);
}

export function dismissSheet(sheet: HTMLDialogElement | null) {
  if (sheet?.open) leaveSheet(sheet,()=>sheet.close());
}

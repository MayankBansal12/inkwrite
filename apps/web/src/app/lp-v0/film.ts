import { asset } from "./assets";

export type Films = { wide: string; wideLow: string; phone: string; phoneLow: string; poster: string; posterPhone: string };

export const films: Films = {
  wide: asset("demo.mp4"), wideLow: asset("demo-low.mp4"),
  phone: asset("demo-phone.mp4"), phoneLow: asset("demo-phone-low.mp4"),
  poster: asset("poster.jpg"), posterPhone: asset("poster-phone.jpg"),
};

// Also serialized by pen.ts so a tap can start playback before hydration.
export function startFilm(video: HTMLVideoElement, films: Films, phone: boolean) {
  const link = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  const low = video.dataset.low === "true" || !!(link && (link.saveData || /^(slow-2g|2g|3g)$/.test(link.effectiveType || "")));
  const pick = (small: boolean) => phone ? (small ? films.phoneLow : films.phone) : (small ? films.wideLow : films.wide);
  const src = pick(low);
  if (video.getAttribute("src") !== src) {
    const at = video.currentTime;
    video.muted = true;
    video.dataset.low = String(low);
    video.src = src;
    if (at) video.currentTime = at;
  }
  const playing = video.play();
  // Time out a stalled high-resolution stream without disturbing a pause or seek.
  if (!low) setTimeout(() => {
    if (video.getAttribute("src") !== src || video.paused || video.readyState >= 3) return;
    const at = video.currentTime;
    video.dataset.low = "true";
    video.src = pick(true);
    video.currentTime = at;
    video.play().catch(() => {});
  }, 4000);
  return playing;
}

// A hundred seats, with two aisles. Filling a seat increases absorption in
// this illustrative model. Its endpoints are the two notes in Sound check.
function auditorium() {
  const seats:string[] = [];
  for (let row=0; row<5; row++) {
    const count = 16 + row*2;
    const radius = 135 + row*33;
    for (let i=0; i<count; i++) {
      const offset = i - (count-1)/2;
      const angle = (offset*23 + (Math.abs(offset)>count/4 ? Math.sign(offset)*17 : 0)) / radius;
      const x = Math.round(320 + radius*Math.sin(angle));
      const y = Math.round(18 + radius*Math.cos(angle)*.94);
      seats.push(`<use href="#seat" x="${x}" y="${y}" transform="rotate(${Math.round(-angle*48)} ${x} ${y})"/>`);
    }
  }
  return seats.join("");
}

const stage = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 292" role="img" aria-label="A stage with a hundred seats in five curved rows">
  <defs>
    <radialGradient id="glow" cy="5%" r="75%"><stop stop-color="#ec8553" stop-opacity=".5"/><stop offset="1" stop-color="#63273d" stop-opacity="0"/></radialGradient>
    <linearGradient id="wood" x2="0" y2="1"><stop stop-color="#f7ac65"/><stop offset="1" stop-color="#ffd69b"/></linearGradient>
    <g id="seat">
      <rect x="-9" y="-7" width="18" height="17" rx="5" fill="#34314f" stroke="#86819e"/>
      <circle r="6" cy="-3" fill="currentColor"/>
      <rect x="-9" width="18" height="10" rx="4" fill="currentColor"/>
      <path d="M-8 4Q0 1 8 4" fill="none" stroke="#453249" stroke-width="1.6"/>
    </g>
  </defs>
  <rect width="640" height="292" fill="url(#glow)"/>
  <path d="M199 0H441L466 38Q320 79 174 38Z" fill="#a35d43"/>
  <path d="M199 0H441L466 31Q320 72 174 31Z" fill="url(#wood)"/>
  <text x="320" y="30" text-anchor="middle" fill="#622e22" style="font:600 16px monospace;letter-spacing:4px">STAGE</text>
  <g fill="none" stroke="#ffdb9a" stroke-width="2" stroke-linecap="round">
    <path d="M268 69Q320 85 372 69"/><path opacity=".68" d="M247 83Q320 107 393 83"/>
    <path opacity=".35" d="M226 98Q320 129 414 98"/>
  </g>
  <g color="#ffb363"><!-- seats --></g>
</svg>`;

export const drawing = stage.replace("<!-- seats -->",auditorium());

// Put the editable assumptions first. The exact same source runs when
// pasted into an ordinary /html block, outside this demonstration.
export const model = `<!-- Sound check. Try changing 2.4 to 4. -->
<script>
const emptyHall = 2.4; // seconds
const fullHall = 1.2;

function echoTime(people) {
  const fraction = people / 100;
  return emptyHall / (1 + fraction * (emptyHall / fullHall - 1));
}
</script>
<style>
* { box-sizing:border-box }
body { margin:0; padding:0 0 12px; background:#201e35; color:#f9eedd; font:14px/1.5 ui-monospace,monospace }
svg { display:block; margin:auto; width:min(100%,620px) }
use { color:#47445e }
use.full { color:#ffb363 }
label { display:flex; align-items:center; justify-content:space-between; gap:24px; margin:10px 6% 0; padding-top:12px; border-top:1px solid #ffffff29 }
span { display:block; color:#cfc7dc; font-size:12px }
output { min-width:8ch; font-size:20px; white-space:nowrap }
output:last-child { text-align:right; color:#ffd28e }
@media (forced-colors:none) { ::selection { background:#ffbd64; color:#1d2033 } }
input:focus-visible { outline:2px solid #ffbd64; outline-offset:2px }
input { flex:1; min-width:0; margin:0; height:42px; accent-color:#ffb363; cursor:grab; touch-action:pan-y }
@media(max-width:470px) {
  label { display:grid; grid-template-columns:1fr 1fr; gap:4px; }
  input { grid-area:2 / 1 / 3 / 3; width:100% }
  output { font-size:18px }
}
@media(prefers-reduced-motion:no-preference) { use { transition:color 160ms ease } }
</style>
${stage}
<label><output><span>Audience</span><b id="seats">0%</b></output>
<input type="range" aria-label="Audience" min="0" max="100" value="0">
<output><span>Echo</span><b id="echo">2.4 s</b></output></label>
<script>
// Five curved rows, with an aisle on either side.
const rows = document.querySelector('svg > g:last-child');
[16,18,20,22,24].forEach((count, row) => {
  const radius = 135 + row*33;
  for (let i=0; i<count; i++) {
    const offset = i - (count-1)/2;
    const aisle = Math.abs(offset)>count/4 ? Math.sign(offset)*17 : 0;
    const angle = (offset*23 + aisle) / radius;
    const x = 320 + radius*Math.sin(angle);
    const y = 18 + radius*Math.cos(angle)*.94;
    const seat = document.createElementNS(rows.namespaceURI,'use');
    seat.setAttribute('href','#seat');
    seat.setAttribute('transform','translate('+x+' '+y+') rotate('+(-angle*48)+')');
    rows.appendChild(seat);
  }
});
const slider = document.querySelector('input');
const audience = Array.from(document.querySelectorAll('use'));
const seats = document.getElementById('seats');
const echo = document.getElementById('echo');
function draw() {
  const count = slider.valueAsNumber;
  const seconds = echoTime(count).toFixed(1);
  seats.textContent = count+'%';
  echo.textContent = seconds+' s';
  slider.setAttribute('aria-valuetext', count+' seats filled, '+seconds+' seconds');
  // Scatter arrivals between rows instead of filling one row at a time.
  audience.forEach((seat,i) => seat.classList.toggle('full', i*37%100<count));
}
slider.addEventListener('input',draw);
draw();
</script>`;

// Keep the landing page's playback controls out of the document itself.
export const playback = `<script>
let held = false;
addEventListener('message', event => {
  if (event.source!==parent) return;
  if (event.data?.resume) held = false;
  const value = event.data?.occupancy;
  if (held || !Number.isFinite(value)) return;
  slider.value = value;
  draw();
});
function take() {
  held = true;
  parent.postMessage({hallDrag:true}, '*');
}
slider.addEventListener('focus',take);
slider.addEventListener('pointerdown',take);
slider.addEventListener('input',take);
parent.postMessage({hallReady:true}, '*');
</script>`;

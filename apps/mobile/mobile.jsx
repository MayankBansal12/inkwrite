import {createRoot} from "react-dom/client";
import {lazy, Suspense, useEffect, useRef, useState} from "react";
import "@/app/fonts.css";
import {EditorLogo} from "@/editor/EditorLogo";
import {Ink} from "@/components/Ink";
import "./welcome.css";

const key = "inkwrite.intro.completed";
const workspace = import("./workspace");
const Workspace = lazy(() => workspace);

function isNew() {
  try { return localStorage.getItem(key) !== "yes"; }
  catch { return true; }
}

const privatePreview = location.hostname.endsWith(".getbb.app");
const pages = [
  ["A place to write.", "Start with a thought, a sketch, or a blank page. Keep writing even when you’re offline."],
  ["Meet Ink.", "Select a passage to ask for ideas or a rewrite. You choose which changes make it onto the page."],
  ["Write together.", privatePreview ? "This private preview opens bb sign-in first. Then use your Inkwrite account to sync and write with others." : "Sign in to open your cloud documents and edit with others. Device drafts stay on this phone."],
];

function Illustration({step}) {
  return <div className="scene" data-art={step} aria-hidden="true">
    <svg viewBox="0 0 320 320" className="story">
      <defs>
        <linearGradient id="leaf"><stop stopColor="#fffdf4"/><stop offset="1" stopColor="#f8ecd9"/></linearGradient>
        <linearGradient id="fold"><stop stopColor="#e8dbcc"/><stop offset=".12" stopColor="#fff9ee"/><stop offset="1" stopColor="#fffdf8"/></linearGradient>
      </defs>
      {step===0 && <g transform="rotate(-9 160 175)">
        <g className="journal">
          <path d="M32 108Q99 98 159 128Q214 100 289 108L294 237Q224 229 160 261Q91 230 27 236Z" fill="#292c7a" stroke="#292c7a" strokeWidth="9" strokeLinejoin="round"/>
          <path d="M35 103L158 124L284 103L288 231Q219 222 160 253Q91 223 30 230Z" fill="#d6bb9b"/>
          <path d="M40 90Q103 85 160 119L160 248Q95 207 33 219Z" fill="url(#leaf)"/>
          <path d="M160 119Q215 85 281 90L284 218Q222 213 160 248Z" fill="url(#fold)"/>
          <path d="M180 111Q185 173 184 278L193 267L201 272Q197 195 194 105" fill="#db7049"/>
          <g fill="none" stroke="#7793bb" opacity=".42">
            {[0,1,2,3,4,5].map(i=><path key={i} transform={'translate(0 '+(i*16)+')'} d="M51 120Q90 118 146 141 M205 125Q232 114 268 113"/>)}
          </g>
          <g fill="none" stroke="#2b2f8f" strokeLinecap="round" strokeWidth="2.5">
            <path className="trace" pathLength="1" d="M54 116q15 -26 5 -4t14 -2q-3 19 7 2q-2 12 9 7t9 2t12 2m-58 10q11 -12 11 -3t7 0t8 2t10 3t15 2t11 3t13 3m-74 5q11 -10 9 0t11 -1t5 5t12 2t7 2t10 1"/>
            <path className="trace" pathLength="1" d="M206 189l17 -25l9 10l15 -31l23 39q-30 -6 -64 7m28 -58q11 -19 15 -2q-3 -10 12 -11"/>
          </g>
        </g>
        <g className="pen" transform="translate(105 161) rotate(29)">
          <path d="M0 0L-7 -24H7Z" fill="#e8b47e"/><path d="M0 0L-3 -9H3Z" fill="#282544"/>
          <rect x="-7" y="-135" width="14" height="112" rx="2" fill="#e69029"/>
          <path d="M-5 -133V-24" stroke="#ffce60" strokeWidth="4"/>
          <rect x="-7" y="-143" width="14" height="15" rx="5" fill="#f07e66"/>
          <rect x="-8" y="-133" width="16" height="10" rx="1" fill="#31325f"/>
        </g>
      </g>}
      {step===1 && <>
        <g fill="none" stroke="#ffedba" strokeWidth="2" strokeLinecap="round">
          <path className="trace" pathLength="1" d="M47 227Q91 205 111 218T84 242Q67 219 147 226T271 212"/>
          <path d="M81 115q-14 -3 -20 -16m35 3l-6 -26m24 18l9 -13"/>
        </g>
        <g className="float"><g transform="translate(91 65) rotate(10 69 69)"><Ink size={138}/></g></g>
      </>}
      {step===2 && <>
        <path className="trace" d="M-8 252C78 294 152 181 85 167C23 157 63 271 177 161" pathLength="1" stroke="#343682" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
        <g className="float"><g className="journal" transform="rotate(7 185 130)">
          <path d="M58 130L274 45L164 208L143 155Z" fill="#fffdf3"/>
          <path d="M143 155L274 45L124 146L126 201Z" fill="#8f9ada"/>
          <path d="M143 155L126 201L162 181Z" fill="#343778"/>
          <path d="M143 155L274 45L164 208Z" fill="#fef3d5"/>
        </g></g>
      </>}
      {[[45,69,8],[249,89,11],[271,186,6],[61,202,5],[209,56,4]].map(([x,y,r],i)=>
        <g key={i} transform={'translate('+x+' '+y+') scale('+r/10+')'}>
          <path className="spark" style={{animationDelay:i*.18+'s'}} d="M0 -14Q1 -1 10 0Q1 2 0 14Q-1 1 -10 0Q-2 -1 0 -14" fill="#fff8d6"/>
        </g>)}
    </svg>
  </div>;
}

function Welcome({finish}) {
  const [step,setStep] = useState(0);
  const start = useRef();
  useEffect(()=>{
    window.inkIntroBack = () => {
      if(!step) return false;
      setStep(step-1);
      return true;
    };
    return ()=> { delete window.inkIntroBack; };
  },[step]);
  function drag(e, offset) {
    e.currentTarget.toggleAttribute("data-dragging",offset!==0);
    if(!matchMedia("(prefers-reduced-motion: reduce)").matches)
      e.currentTarget.style.setProperty("--drag",offset+"px");
  }
  return <main className="first-run" aria-label="Welcome to Inkwrite"
    onTouchStart={e=>start.current=e.touches.length===1?e.touches[0]:null}
    onTouchMove={e=>{
      if(!start.current || e.touches.length!==1) return;
      const dx=e.touches[0].clientX-start.current.clientX;
      if(Math.abs(dx)>Math.abs(e.touches[0].clientY-start.current.clientY)) {
        const edge=(step===0 && dx>0)||(step===2 && dx<0);
        drag(e,dx*(edge ? .12 : .9));
      }
    }}
    onTouchCancel={e=>{start.current=null;drag(e,0);}}
    onTouchEnd={e=>{
      drag(e,0);
      if(!start.current) return;
      const dx=e.changedTouches[0].clientX-start.current.clientX;
      const dy=e.changedTouches[0].clientY-start.current.clientY;
      start.current=null;
      if(Math.abs(dx)>Math.max(52,Math.abs(dy)*1.6)) setStep(Math.min(2,Math.max(0,step-Math.sign(dx))));
    }}>
    <header><div><EditorLogo/></div>
      {step<2 ? <button onClick={()=>setStep(2)}>Skip</button> : <button onClick={()=>setStep(1)}>Back</button>}
    </header>
    <div className="art-window">
      <div className="art-strip" style={{"--position":-step*100+"%"}}>
        {pages.map((_,i)=><Illustration key={i} step={i}/>)}
      </div>
    </div>
    <section aria-live="polite">
      <div className="progress" aria-label={'Page '+(step+1)+' of 3'}>{pages.map((_,i)=><i key={i} aria-current={i===step}/>)}</div>
      <div key={step} className="copy"><h1>{pages[step][0]}</h1><p>{pages[step][1]}</p></div>
    </section>
    <footer>
      {step===2 ? <a href="/docs" onClick={()=>setTimeout(finish,0)}>Sign in to Inkwrite</a>
        : <button onClick={()=>setStep(step+1)}>{step===0?"Get started":"Continue"} <span aria-hidden="true">→</span></button>}
      <button className="local" onClick={finish}>{step===2?"Continue on this device":"Go to my documents"}</button>
    </footer>
  </main>;
}

function Mobile() {
  const [intro,show] = useState(isNew);
  const [opening,open] = useState(false);
  const finish = () => {
    try { localStorage.setItem(key,"yes"); } catch { /* Writing still works without the preference. */ }
    open(true);
  };
  return <>
    {intro && <Welcome finish={finish}/>}
    {(!intro || opening) && <Suspense fallback={intro ? null : <div className="ink-loading"><Ink size={52}/></div>}>
      <Workspace ready={intro ? ()=>show(false) : undefined}/>
    </Suspense>}
  </>;
}
createRoot(document.getElementById("root")).render(<Mobile/>);

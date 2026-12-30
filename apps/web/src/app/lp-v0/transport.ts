import {useCallback,useEffect,useRef,useState,type RefObject} from "react";
import {navigating} from "./navigation";

import { editLength } from "./recording";
const threshold=1/3;
const approach=200;

// Plays the seating change once, while a third of the card is on screen, then
// holds the last frame. Scrolling away pauses it.
export function useTransport(root:RefObject<HTMLElement|null>, prepared:boolean, stopped:boolean) {
  const [mounted,setMounted]=useState(false);
  const ready=mounted && prepared;
  const onReady=useCallback(()=>setMounted(true),[]);
  const elapsed=useRef(0);
  const [phase,setPhase]=useState<number|null>(null);

  useEffect(()=>{
    if(!ready || stopped)return;
    const node=root.current!;
    const section=node.closest<HTMLElement>("[data-feature]");
    const media=matchMedia("(prefers-reduced-motion: reduce)");
    let frame=0;
    let previous=0;

    const present=()=>setPhase(Math.floor(elapsed.current));
    function tick(now:number){
      if(previous)elapsed.current=Math.min(editLength,elapsed.current+now-previous);
      previous=now;
      present();
      frame=elapsed.current<editLength?requestAnimationFrame(tick):0;
    }
    function stop(){
      cancelAnimationFrame(frame);
      frame=previous=0;
    }
    function sync(){
      const {top,bottom,height}=node.getBoundingClientRect();
      const near=bottom>=-approach && top<=innerHeight+approach;
      const visible=Math.min(bottom,innerHeight)-Math.max(0,top);
      if(!near || section?.dataset.feature==="dim" || media.matches || document.hidden || visible<height*threshold || navigating()){
        stop();
        // A partially visible card keeps the exact same document and clock.
        // Prime it before entry, even when approaching from below.
        if(media.matches)setPhase(editLength);
        else if(!near)setPhase(null);
        else present();
      }else if(!frame){
        present();
        if(elapsed.current<editLength)frame=requestAnimationFrame(tick);
      }
    }
    const observer=new IntersectionObserver(sync,{threshold:[0,threshold]});
    const nearby=new IntersectionObserver(sync,{rootMargin:approach+"px 0px"});
    observer.observe(node);
    const focus=new MutationObserver(sync);
    if(section)focus.observe(section,{attributeFilter:["data-feature"]});
    nearby.observe(node);
    sync();
    media.addEventListener("change",sync);
    document.addEventListener("visibilitychange",sync);
    node.addEventListener("play-on-arrival",sync);
    window.addEventListener("navigation-settled",sync);
    return ()=>{
      stop();
      observer.disconnect();
      focus.disconnect();
      nearby.disconnect();
      media.removeEventListener("change",sync);
      document.removeEventListener("visibilitychange",sync);
      node.removeEventListener("play-on-arrival",sync);
      window.removeEventListener("navigation-settled",sync);
    };
  },[root,ready,stopped]);

  const resting=!ready || (!stopped && phase===null);
  return {time:stopped || phase===null ? editLength : phase, ready,onReady,resting};
}

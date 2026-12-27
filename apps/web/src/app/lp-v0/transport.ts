import {useCallback,useEffect,useRef,useState,type RefObject} from "react";
import {navigating} from "./navigation";

import { editLength } from "./recording";
const threshold=1/3;
const approach=200;

// Plays the lamp's edit once, while a third of the card is on screen, then
// holds the last frame. Scrolling away pauses it.
export function useTransport(root:RefObject<HTMLElement|null>, prepared:boolean, live:boolean) {
  const [mounted,setMounted]=useState(false);
  const ready=mounted && prepared;
  const onReady=useCallback(()=>setMounted(true),[]);
  const elapsed=useRef(0);
  const [phase,setPhase]=useState<number|null>(null);

  useEffect(()=>{
    if(!ready || live)return;
    const node=root.current!;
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
      if(!near || media.matches || document.hidden || visible<height*threshold || navigating()){
        stop();
        // A partially visible card keeps the exact same document and clock.
        // Prime it before entry, even when approaching from below.
        if(!near || media.matches)setPhase(null);
        else present();
      }else if(!frame){
        present();
        if(elapsed.current<editLength)frame=requestAnimationFrame(tick);
      }
    }
    const observer=new IntersectionObserver(sync,{threshold:[0,threshold]});
    const nearby=new IntersectionObserver(sync,{rootMargin:approach+"px 0px"});
    observer.observe(node);
    nearby.observe(node);
    sync();
    media.addEventListener("change",sync);
    document.addEventListener("visibilitychange",sync);
    node.addEventListener("play-on-arrival",sync);
    window.addEventListener("navigation-settled",sync);
    return ()=>{
      stop();
      observer.disconnect();
      nearby.disconnect();
      media.removeEventListener("change",sync);
      document.removeEventListener("visibilitychange",sync);
      node.removeEventListener("play-on-arrival",sync);
      window.removeEventListener("navigation-settled",sync);
    };
  },[root,ready,live]);

  const resting=!ready || (!live && phase===null);
  return {time:live || phase===null ? editLength : phase, ready,onReady,resting};
}

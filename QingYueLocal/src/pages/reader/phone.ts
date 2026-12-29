import {inBorder} from "./displayRules";
import {applyAccent} from "../appearance";
import {get} from "./readingPrefs";
import {ConfigService as config} from "../../qingyue";
// Only the top-level WebView receives this port. Book frames have no native bridge.
export const phone = /Android.*; wv\)/.test(navigator.userAgent);
let port: MessagePort | undefined;
if(phone){
  applyAccent(localStorage.getItem("uiAccent"));
  document.addEventListener("click",e=>{
    if(e.isTrusted && (e.target as Element)?.closest?.(".ms button,.phone-reading button") &&
       localStorage.getItem("uiHaptic")!=="off")port?.postMessage("haptic");
  },true);
}
let releaseHold:(()=>void)|undefined;
let settings = "reset";
window.addEventListener("message", e => {
  if (e.data !== "reader-controls" || !e.ports.length || e.source) return;
  port?.close();
  port = e.ports[0];
  port.onmessage=e=>e.data==="release"?releaseHold?.():e.data==="captured"?captured?.():window.dispatchEvent(new CustomEvent("phoneBattery",{detail:e.data}));
  port.postMessage(settings);
});
export function display(value?: {orientation:string;immersive:boolean;brightness:number; awake:boolean; volume:boolean; color:string}) {
  settings = value ? JSON.stringify(value) : "reset";
  port?.postMessage(settings);
}


let captured:(()=>void)|undefined;
let preview:Promise<void>|undefined;
let restore:(()=>Promise<void>)|undefined;
let snapshot:Promise<void>|undefined;
let cancelling=false;
function send(leaf:string,fields={}){
 port?.postMessage(JSON.stringify({leaf,...fields}));
}
export function previewTurn(style:string,speed:number,shadow:number){
 if(style!=="none"&&!matchMedia("(prefers-reduced-motion: reduce)").matches)
   send("demo",{style,speed,shadow,dir:1,y:.65});
}
function begin(style:string,dir:number,y:number,drag=false){
 if(!port||style==="none"||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
 snapshot=new Promise<void>(resolve=>{captured=resolve;setTimeout(resolve,170)});
 const api=(window as any).readingGesture;
 send("start",{style,dir,y,speed:api?.layout()?.speed||100,shadow:api?.layout()?.shadow??100});
 if(drag&&api){
   const pending=snapshot;
   preview=pending.then(async()=>{
     if(snapshot!==pending)return;
     restore=await api.preview(dir);
     if(style==="slide"&&restore)requestAnimationFrame(()=>{
       if(pending===snapshot)send("prepared");
     });
   });
 }
}
export function cancelLeaf(){
 if(!snapshot)return;
 cancelling=true;
 const task=preview;snapshot=undefined;preview=undefined;
 void (async()=>{try{await task;await restore?.()}finally{restore=undefined;cancelling=false;send("cancel")}})();
}
export async function leafTurn(fn:()=>Promise<any>,dir:number,style:string){
 if(!snapshot)begin(style,dir,.55);
 if(!snapshot)return fn();
 const pending=snapshot;
 try{await pending;await preview;
 const rendered=!!restore;restore=undefined;preview=undefined;snapshot=undefined;
 if(!rendered)await fn();await new Promise<void>(ok=>requestAnimationFrame(()=>ok()));send("done")}
 catch(e){send("cancel");throw e}
}
export const gridOptions=["上一页","菜单","下一页","目录","书签","日夜","回退","无操作"];
export const defaultGrid=[0,1,2,0,1,2,0,1,2];
export const readGrid=():number[]=>config.getObjectConfig("zones","phoneGestures",defaultGrid);
const bound=new WeakSet<Document>();
let single=0,last=0,px=0,py=0;
export function bindPhoneTouch(doc:Document){
 if(!phone||bound.has(doc))return;
 bound.add(doc);
 const api=()=> (window as any).readingGesture;
 let start:{x:number;y:number;t:number;level:number}|null=null;
 let kind="",dir=0,hold=0,repeat=0;
 const stop=()=>{clearTimeout(hold);clearInterval(repeat)};
 const cancel=()=>{stop();start=null;kind="";cancelLeaf()};
 doc.addEventListener("touchstart",e=>{
   releaseHold?.();releaseHold=stop;stop();start=null;kind="";
   const a=api(),target=e.target as Element;
   if(cancelling||!a?.canTap()||e.touches.length!==1||target.closest?.("a,button,input,textarea,select,video,audio,[contenteditable=true],[data-key],.reader-sheet,.reader-tools,.reader-scrim")||
     (doc===document&&!target.closest?.(".phone-reading"))||doc.getSelection()?.toString().trim())return;
   const p=e.touches[0];
   const layout=a.layout();
   if(inBorder(p.screenX,p.screenY,screen.width,screen.height,layout.edges.length?layout.edges:Array(4).fill(layout.edge)))return;
   start={x:p.screenX,y:p.screenY,t:performance.now(),level:a.level()};
   const edge=start.x/screen.width;
   if(!a.scroll()&&a.enabled("hold")&&(edge<.16||edge>.84)){
     // Reserve only the enabled outer strips. Android otherwise selects text
     // and consumes the finger-up event before the repeat timer can stop.
     if(e.cancelable)e.preventDefault();
     hold=window.setTimeout(()=>{
       if(!start||!api()?.ready()||doc.getSelection()?.toString().trim())return;
       kind="hold";const step=()=>{if(!start||!api()||performance.now()-start.t>12000){stop();return}if(api().ready())api().turn(edge<.16?-1:1,true)};
       step();repeat=window.setInterval(step,240);
     },420);
   }
 },{capture:true,passive:false});
 doc.addEventListener("touchcancel",cancel,{capture:true,passive:true});
 doc.addEventListener("touchmove",e=>{
   const a=api();
   if(!start||e.touches.length!==1||!a?.canTap()){cancel();return}
   const p=e.touches[0],dx=p.screenX-start.x,dy=p.screenY-start.y;
   if(kind==="hold"||(!kind&&Math.hypot(dx,dy)<9))return;
   stop();
   if(!kind){
     if(Math.abs(dx)>Math.abs(dy)*1.45&&!a.scroll()){
       dir=dx<0?1:-1;kind="drag";if(a.ready())begin(a.effect(),dir,start.y/screen.height,true);
     }else if(Math.abs(dy)>Math.abs(dx)&&start.y<screen.height*.17&&dy>0&&a.enabled("pull"))kind="pull";
     else if(Math.abs(dy)>Math.abs(dx)&&start.x<screen.width*.16&&a.enabled("dim"))kind="dim";
     else kind="free";
   }
   if(kind==="free")return;
   if(e.cancelable)e.preventDefault();
   if(kind==="drag"&&snapshot)send("drag",{amount:Math.max(0,-dir*dx/screen.width)});
   if(kind==="dim")a.light(Math.round(Math.min(100,Math.max(4,start.level-135*dy/screen.height))));
 },{capture:true,passive:false});
 doc.addEventListener("touchend",e=>{
   const from=start,a=api();stop();start=null;
   if(!from||!a?.canTap()||e.touches.length||doc.getSelection()?.toString().trim()){cancelLeaf();return}
   const p=e.changedTouches[0],dx=p.screenX-from.x,dy=p.screenY-from.y;
   if(kind==="free")return;
   if(kind==="drag"){
     if(-dir*dx>screen.width*a.layout().distance/100)a.turn(dir);
     else cancelLeaf();
   }else if(kind==="pull"){if(dy>65)a.action(4)}
   else if(!kind&&Math.abs(dx)>screen.width*a.layout().distance/100&&Math.abs(dx)>Math.abs(dy)*1.5)a.turn(dx<0?1:-1);
   else if(!kind&&Math.hypot(dx,dy)<12&&performance.now()-from.t<420){
     if((e.target as Element).closest?.("img")&&!document.querySelector(".phone-fixed"))return;
     const x=from.x/screen.width,y=from.y/screen.height;
     const edge=(Number(get("phoneEdge"))||30)/100;
     const map=get("phoneTap");
     const action=map==="grid"?readGrid()[Math.min(2,Math.floor(y*3))*3+Math.min(2,Math.floor(x*3))]:
       x<edge?(map==="both"||map==="reverse"?2:0):x>1-edge?(map==="reverse"?0:2):1;
     if(a.enabled("double")){
       const now=performance.now();
       if(single&&now-last<270&&Math.hypot(px-from.x,py-from.y)<42){
         clearTimeout(single);single=0;a.action(5);
       }else{
         clearTimeout(single);last=now;px=from.x;py=from.y;
         single=window.setTimeout(()=>{single=0;if(api()===a&&a.ready())a.action(action)},270);
       }
     }else a.action(action);
   }
   if(e.cancelable)e.preventDefault();
 },{capture:true,passive:false});
}

import {readBody,Part} from "./novel";

// Repeated paragraphs cannot be distinguished by matching their text alone.
export function chapterPlace(r:any,p:any){
 if(!r?.phoneNovel||p?.chapterDocIndex==null)return p;
 const i=Number(p.chapterDocIndex);
 if(r.readerMode==="scroll"){
   const node=r.getDocument()?.querySelector('[data-flow-chapter="'+i+'"]');
   if(!node)return p;
   return {...p,phoneFraction:Math.max(0,Math.min(1,(r.element.scrollTop-node.offsetTop)/Math.max(1,node.offsetHeight)))};
 }
 const info=r.getProgress();
 return info?.totalPage?{...p,phoneFraction:Math.max(0,(info.currentPage-1)/info.totalPage)}:p;
}
export async function alignChapter(r:any,place:any){
 if(!r?.phoneNovel)return;
 if(!Number.isFinite(place?.phoneFraction)){
   // v1 can store a paragraph XPath without a page fraction. Repeated text
   // sometimes resolves to an earlier paragraph in the same chapter.
   const current=r.getPosition();
   if(r.readerMode!=="scroll"&&place?.xpath&&place.text&&current?.text===place.text&&
      current.chapterDocIndex===place.chapterDocIndex&&current.xpath!==place.xpath&&
      /^\/body\/DocFragment\[\d+\]\/body\/p\[\d+\]$/.test(place.xpath)){
     try{await r.goToXpath(place.xpath)}catch{/* Keep the engine position for an obsolete XPath. */}
   }
   return;
 }
 await new Promise<void>(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok())));
 if(Number(r.getPosition()?.chapterDocIndex)!==Number(place.chapterDocIndex))return;
 if(r.readerMode==="scroll"){
   // The engine emits rendered after goToPosition resolves. Wait for the
   // correct section and the neighbouring sections to finish layout.
   const selector='[data-flow-chapter="'+Number(place.chapterDocIndex)+'"]';
   let node:HTMLElement|null=null;
   const deadline=performance.now()+1800;
   while(performance.now()<deadline){
     if(!r.element?.isConnected||Number(r.getPosition()?.chapterDocIndex)!==Number(place.chapterDocIndex))return;
     node=r.getDocument()?.querySelector(selector);
     if(node?.offsetHeight&&r.phoneNovel.mounted===Number(place.chapterDocIndex))break;
     await new Promise<void>(ok=>requestAnimationFrame(()=>ok()));
   }
   if(!node?.isConnected)return;
   r.element.scrollTop=node.offsetTop+Math.round(place.phoneFraction*node.offsetHeight);
   await r.record();
 }else{
   const info=await r.getProgress();
   if(info?.totalPage)await r.goToPage(1+Math.min(info.totalPage-1,Math.floor(place.phoneFraction*info.totalPage+.00001)));
 }
}

// Keep only nearby TXT chapters mounted. Preserve the first visible line when
// prepending/removing sections, including when the reader scrolls backwards.
export function continuous(r:any){
 if(!r?.phoneNovel||r.readerMode!=="scroll")return;
 const parts:Part[]=r.phoneNovel.parts, area=r.element as HTMLElement;
 const original=r.recordPosition,progress=r.getProgress;
 const frame=()=>r.getIframe() as HTMLIFrameElement;
 const body=()=>r.getDocument()?.body as HTMLElement|undefined;
 let disposed=false,serial=0,updating=false,timer=0,active=-1;
 function sections(){return Array.from(body()?.querySelectorAll<HTMLElement>(":scope > [data-flow-chapter]")||[])}
 function current(){
   const rows=sections();
   return rows.filter(el=>el.offsetTop<=area.scrollTop+24).pop()||rows[0];
 }
 function locate(){
   const node=current();
   if(!node)return;
   const i=Number(node.dataset.flowChapter),info=r.getChapterDoc()[i];
   if(!info)return;
   const y=Math.max(0,area.scrollTop-node.offsetTop);
   const fraction=Math.min(1,y/Math.max(1,node.offsetHeight));
   Object.assign(r.tempLocation,{chapterDocIndex:i,chapterHref:info.href,chapterTitle:info.label,percentage:(i+fraction)/parts.length,phoneFraction:fraction});
 }
 r.recordPosition=async function(doc:Document){
   const saved=await original.call(r,doc);locate();return saved;
 };
 r.getProgress=function(){
   const node=current();
   if(!node)return progress.call(r);
   const height=Math.max(1,area.clientHeight);
   const totalPage=Math.max(1,Math.ceil(node.offsetHeight/height));
   return {totalPage,currentPage:Math.min(totalPage,Math.max(1,1+Math.floor((area.scrollTop-node.offsetTop+24)/height)))};
 };
 function size(){
   const rows=sections(),last=rows[rows.length-1];
   if(last)frame().style.height=(last.offsetTop+last.offsetHeight+12)+"px";
 }
 async function extend(){
   const root=body(),anchor=current();
   if(disposed||!root||!anchor||updating)return;
   const i=Number(anchor.dataset.flowChapter);
   if(active===i)return;
   updating=true;const token=serial;
   try{
     const nodes=sections(),add:HTMLElement[]=[];
     for(let k=Math.max(0,i-2);k<=Math.min(i+3,parts.length-1);k++){
       if(nodes.some(n=>Number(n.dataset.flowChapter)===k))continue;
       const part=parts[k],node=root.ownerDocument.createElement("section");
       node.dataset.flowChapter=String(k);
       node.style.display="flow-root";
       if(part.title){const h=root.ownerDocument.createElement("h1");h.textContent=part.title;node.append(h)}
       for(const line of (await readBody(part)).split("\n")){
         const p=root.ownerDocument.createElement("p");p.textContent=line;node.append(p);
       }
       add.push(node);
     }
     if(token!==serial||disposed||!anchor.isConnected)return;
     const before=anchor.offsetTop-area.scrollTop;
     for(const n of nodes)if(Math.abs(Number(n.dataset.flowChapter)-i)>3)n.remove();
     for(const n of add){
       const next=sections().find(x=>Number(x.dataset.flowChapter)>Number(n.dataset.flowChapter));
       root.insertBefore(n,next||null);
     }
     size();area.scrollTop=anchor.offsetTop-before;active=i;r.phoneNovel.mounted=i;locate();
   }finally{updating=false}
 }
 function mount(){
   const root=body();
   if(!root||disposed||sections().length)return;
   const i=Number(r.getPosition()?.chapterDocIndex||0);
   if(!parts[i]||!root.childNodes.length)return;
   serial++;active=-1;r.phoneNovel.mounted=-1;
   const section=root.ownerDocument.createElement("section");
   section.dataset.flowChapter=String(i);section.style.display="flow-root";
   const top=area.scrollTop;
   while(root.firstChild)section.append(root.firstChild);
   root.append(section);size();area.scrollTop=top;
   void extend();
 }
 function onScroll(){
   if(disposed||!sections().length)return;
   locate();void extend();
   clearTimeout(timer);timer=window.setTimeout(()=>{if(!disposed&&sections().length)void r.record()},160);
 }
 const render=()=>requestAnimationFrame(mount);
 r.on("rendered",render);area.addEventListener("scroll",onScroll,{passive:true});
 const wait=setTimeout(mount,260);
 return ()=>{
   disposed=true;clearTimeout(wait);clearTimeout(timer);
   area.removeEventListener("scroll",onScroll);r.off?.("rendered",render);
   r.recordPosition=original;r.getProgress=progress;
 };
}

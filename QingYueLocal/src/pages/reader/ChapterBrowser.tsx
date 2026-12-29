import {useLayoutEffect,useState,useRef,useMemo} from "react";
import {ConfigService as config} from "../../qingyue";

import type {Part} from "./novel";
type Props={parts?:Part[];chapters:any[];current:number;label:(s:string,i:number)=>string;jump:(c:any)=>void;bookKey:string};
export function ChapterBrowser({parts,chapters,current,label,jump,bookKey}:Props){
 const [folded,fold]=useState<string[]>([]);
 const [query,search]=useState("");
 const [reverse,flip]=useState(false);
 const [offset,scroll]=useState(0);
 const [focus,reset]=useState(0);
 const ref=useRef<HTMLDivElement>(null);
 const read=config.getObjectConfig(bookKey,"phoneChapters",{});
 const list=useMemo(()=>{
   const q=query.trim().toLowerCase();
   const items=chapters.map((c,i)=>({c,i,title:label(c.label,i)})).filter(b=>b.title.toLowerCase().includes(q)&&(q||parts?.[b.i]?.isVolume||!folded.includes(parts?.[b.i]?.group||"")));
   return reverse?items.reverse():items;
 },[chapters,query,reverse,folded]);
 const height=54;
 function seek(i:number,center=false){
   const el=ref.current;
   if(el){el.scrollTop=i*height-(center?(el.clientHeight-height)/2:0);scroll(el.scrollTop)}
 }
 useLayoutEffect(()=>{seek(query?0:Math.max(0,list.findIndex(b=>b.i===current)),true)},[focus,list]);
 const start=Math.max(0,Math.floor(offset/height)-3);
 const at=Math.min(list.length-1,Math.floor(offset/height));
 return <>
  <div className="reader-query chapters-query">
   <input type="search" placeholder="搜索章节" value={query} onChange={e=>search(e.target.value)}/>
   <button onClick={()=>flip(!reverse)}>{reverse?"正序":"倒序"}</button>
   <button onClick={()=>{search("");fold([]);reset(focus+1)}}>定位当前</button>
  </div>
  {list.length>12&&<div className="reader-progress"><small>{at+1} / {list.length}</small>
   <input aria-label="快速定位章节" type="range" min="0" max={list.length-1} value={at} onChange={e=>seek(+e.target.value)}/></div>}
  <div className="chapter-scroll" ref={ref} onScroll={e=>scroll(e.currentTarget.scrollTop)}>
   {!list.length&&<p>{query?"未找到匹配章节":"本书没有目录，可用进度条跳转。"}</p>}
   <div style={{height:list.length*height,position:"relative"}}>
    {list.slice(start,start+20).map(({c,i,title},n)=><button key={i} aria-pressed={i===current} style={{top:(start+n)*height}} className={parts?.[i]?.isVolume?"volume":parts?.[i]?.group?"subchapter":""} onClick={()=>{
        const p=parts?.[i];
        if(p?.isVolume&&!query)fold(folded.includes(p.group)?folded.filter(g=>g!==p.group):[...folded,p.group]);else jump(c);
      }}>
      <span>{parts?.[i]?.isVolume?(folded.includes(title)?"▸ ":"▾ "):""}{title}</span><small onClick={e=>{e.stopPropagation();jump(c)}}>{parts?.[i]?.isVolume?"打开　":""}{i===current?"正在读":read[c.href||i]===100?"读完":read[c.href||i]?read[c.href||i]+"%":""}</small>
    </button>)}
   </div>
  </div>
 </>
}

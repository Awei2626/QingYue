import {rememberPlace} from "./readingPrefs";
import {useEffect,useRef,useState} from "react";
import {ConfigService as config,HighlightUtil} from "../../qingyue";
import toast from "react-hot-toast";
import {Part,readBody} from "./novel";

type Hit={excerpt:string;title:string;cfi?:string;chapter?:number;line?:number};
async function find(r:any,q:string,alive:()=>boolean):Promise<Hit[]>{
 const parts:Part[]|undefined=r.phoneNovel?.parts;
 if(!parts)return (await r.doSearch(q)).map((h:{cfi:string;excerpt:string})=>({...h,title:JSON.parse(h.cfi).chapterTitle}));
 const hits:Hit[]=[],needle=q.toLowerCase();
 const docs=r.getChapterDoc();
 let last=performance.now();
 for(let i=0;i<parts.length;i++){
   const part=parts[i];
   if(performance.now()-last>14){await new Promise(ok=>setTimeout(ok,0));last=performance.now()}
   if(!alive())break;
   const body=await readBody(part);
   if(!part.title.toLowerCase().includes(needle)&&!body.toLowerCase().includes(needle))continue;
   const lines=[part.title,...body.split("\n")];
   for(let line=0;line<lines.length;line++){
     const text=lines[line];
     const offset=text.toLowerCase().indexOf(needle);
     if(offset<0)continue;
     const title=docs[i].label;
     hits.push({title,excerpt:text.slice(Math.max(0,offset-36),offset+q.length+46),
       chapter:i,line});
   }
 }
 return hits;
}
export default function BookSearch({r,shown,open,close,closed,pdf}:{r:any;shown:boolean;open:()=>void;close:()=>void;closed:boolean;pdf:boolean}){
 const [input,type]=useState(""),[query,setQuery]=useState("");
 const [history,remember]=useState<string[]>(()=>config.getAllListConfig("phoneSearch")||[]);
 const [hits,setHits]=useState<Hit[]>([]),[current,select]=useState(-1),[limit,more]=useState(40);
 const [pending,busy]=useState(false);
 const token=useRef(0);
 // Opening or dismissing the keyboard rebuilds the rendition on some WebViews.
 // The parent is keyed by book, so preserve the results through layout changes.
 useEffect(()=>()=>{token.current++},[]);
 async function run(value:string){
   const q=value.trim();
   if(!q||!r)return;
   const id=++token.current;
   type(q);setQuery(q);busy(true);select(-1);more(40);setHits([]);
   const next=[q,...history.filter(v=>v!==q)].slice(0,12);
   if(history.includes(q))config.deleteListConfig(q,"phoneSearch");
   config.setListConfig(q,"phoneSearch");
   for(const term of history)if(!next.includes(term))config.deleteListConfig(term,"phoneSearch");
   remember(next);
   try{
     const found=await find(r,q,()=>token.current===id);
     if(token.current===id)setHits(found);
   }catch{toast.error("本书暂时无法检索")}
   finally{if(token.current===id)busy(false)}
 }
 async function jump(i:number){
   if(!hits[i]||pending||!r)return;
   busy(true);
   try{
     const hit=hits[i],chapter=hit.chapter??0;
     const part:Part|undefined=r.phoneNovel?.parts[chapter];
     const p=hit.cfi?JSON.parse(hit.cfi):{
       chapterTitle:hit.title,chapterDocIndex:chapter,chapterHref:r.getChapterDoc()[chapter].href,
       text:hit.line&&part?(await readBody(part)).split("\n")[hit.line-1]:part?.title,
       count:"search",percentage:chapter/r.phoneNovel.parts.length,keyword:query
     };
     if(p.cfi)p.count="ignore";
     rememberPlace(location.hash.split("/")[2]?.split("?")[0],r.getPosition());
     await r.goToPosition(JSON.stringify(p));
     let keyword=p.keyword||query;
     if(r.phoneNovel&&config.getReaderConfig("convertChinese")){
       const section=r.getDocument()?.querySelectorAll("p");
       const rendered=hit.line?section?.[hit.line-1]?.textContent:r.getDocument()?.querySelector("h1")?.textContent;
       const at=p.text.toLowerCase().indexOf(query.toLowerCase());
       if(at>=0&&rendered?.length===p.text.length)keyword=rendered.slice(at,at+query.length);
     }
     r.highlightSearchNode(keyword,new HighlightUtil(config).buildSearchHighlightStyle(pdf,false));
     select(i);close();
   }catch{toast.error("未能定位该段落")}
   finally{busy(false)}
 }
 if(!shown)return closed&&current>=0?<div className="reader-findbar">
   <button onClick={open}>{current+1} / {hits.length}</button>
   <button disabled={!current||pending} onClick={()=>jump(current-1)}>上一个</button>
   <button disabled={current===hits.length-1||pending} onClick={()=>jump(current+1)}>下一个</button>
   <button aria-label="结束搜索" onClick={()=>{select(-1);r?.highlightSearchNode("",{})}}>×</button>
 </div>:null;
 return <section className="reader-sheet reader-search-sheet" role="dialog" aria-label="全书搜索">
   <div className="reader-title"><strong>全书搜索</strong><button onClick={close}>关闭</button></div>
   {config.getReaderConfig("convertChinese")&&<p>简繁转换只影响显示，请按原文搜索。</p>}
   <form className="reader-query" onSubmit={e=>{e.preventDefault();(document.activeElement as HTMLElement)?.blur();run(input)}}>
     <input autoFocus type="search" maxLength={100} placeholder="搜索全书" value={input} onChange={e=>{type(e.target.value);if(!e.target.value){token.current++;busy(false);setHits([]);setQuery("");select(-1)}}}/>
     <button disabled={!input.trim()||pending||!r}>搜索</button>
   </form>
   {!query?<><div className="reader-row">搜索历史<button onClick={()=>{for(const v of history)config.deleteListConfig(v,"phoneSearch");remember([])}}>清空</button></div>
     <div className="reader-tags">{history.map(h=><button key={h} onClick={()=>run(h)}>{h}</button>)}</div></>:
     <><p>{pending?"正在查找…":hits.length?"找到 "+hits.length+" 个段落":"没有匹配的文字"}</p>
     <div className="reader-results">{hits.slice(0,limit).map((h,i)=>{
       const at=h.excerpt.toLowerCase().indexOf(query.toLowerCase());
       return <button key={i} aria-pressed={current===i} onClick={()=>jump(i)}>
        <b>{h.title||"正文"}</b><span>{at<0?h.excerpt:<>{h.excerpt.slice(0,at)}<mark>{h.excerpt.slice(at,at+query.length)}</mark>{h.excerpt.slice(at+query.length)}</>}</span>
       </button>})}
       {hits.length>limit&&<button onClick={()=>more(limit+40)}>显示更多</button>}
     </div></>}
 </section>
}

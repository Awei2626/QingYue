import {Slider} from "./DisplayControls";
import {useState,useEffect} from "react";
import toast from "react-hot-toast";
import {ConfigService as config} from "../../qingyue";
import Database from "../../utils/storage/databaseService";
import Book from "../../models/Book";
import {fontList,importFont,previewFont,removeFont} from "./appearance";


export const fields=["隐藏","章节","书名","时间","电量","页码","进度","本章剩余","全书剩余","本章字数","全书字数","时间和电量"];
export type Layout={slots:number[];width:number;opacity:number;speed:number;edge:number;orientation:string};
export function layout():Layout{
 return {slots:[1,0,7,11,5,6],width:100,opacity:28,speed:100,edge:0,orientation:"auto",...config.getObjectConfig("layout","phonePage",{})};
}
export function formatTime(count:number){
 const m=Math.ceil(Math.max(0,count)/450);
 return m>=60?Math.floor(m/60)+" 时 "+m%60+" 分":m+" 分";
}
export function PageOptions({value,apply,edges,changeEdges}:{edges:number[];changeEdges:(v:number[])=>void;value:Layout;apply:(v:Layout)=>void}){
 function change(delta:Partial<Layout>){
   const next={...value,...delta};config.setObjectConfig("layout",next,"phonePage");apply(next);
 }
 const range=(k:"speed"|"width"|"opacity"|"edge",label:string,min:number,max:number,step:number)=><div className="reader-progress">
   <small>{label}</small><input type="range" aria-label={label} min={min} max={max} step={step} value={value[k]} onChange={e=>change({[k]:+e.target.value})}/><small>{value[k]}{k==="edge"?" px":"%"}</small>
 </div>;
 return <>
   <div className="reader-choices">{[["auto","跟随系统"],["portrait","竖屏"],["landscape","横屏"]].map(([v,label])=><button key={v} aria-pressed={value.orientation===v} onClick={()=>change({orientation:v})}>{label}</button>)}</div>
   {range("speed","翻页速度",50,200,10)}
   {range("width","正文宽度",60,100,2)}
   {range("opacity","背景图片不透明度",0,100,1)}
   <p>边缘防误触</p>
   {["左侧","右侧","顶部","底部"].map((name,i)=><Slider key={name} name={name} min={0} max={48} value={edges[i]??value.edge} unit=" px" set={n=>{
     const next=edges.length?[...edges]:Array(4).fill(value.edge);next[i]=n;changeEdges(next);
   }}/>)}
   <p>页眉和页脚 · 从左到右</p>
   <div className="folio-select">{value.slots.map((id,i)=><label key={i}>{i<3?"页眉":"页脚"}{["左","中","右"][i%3]}
     <select value={id} onChange={e=>change({slots:value.slots.map((v,j)=>i===j?+e.target.value:v)})}>
      {fields.map((name,k)=><option key={k} value={k}>{name}</option>)}
     </select></label>)}</div>
   <button className="reader-advanced" onClick={()=>{config.deleteObjectConfig("layout","phonePage");changeEdges([]);apply(layout())}}>恢复页面默认设置</button>
 </>
}
export function LocalFonts({active,choose}:{active:string;choose:(v:string)=>void}){
 const [list,update]=useState(fontList);
 const [id,set]=useState(active);
 const [deleting,ask]=useState("");
 async function preview(key:string){
   try{await previewFont(key);set(key)}catch{toast.error("该字体不可用")}
 }
 useEffect(()=>{if(list.some(f=>f.id===active))void preview(active)},[]);
 return <>
   <div className="sample-font" style={{fontFamily:id}}>山色入窗，风过松林。<br/>Chapter 19 · 1234567890</div>
   <label className="reader-upload">导入本地字体<input type="file" hidden multiple accept=".ttf,.otf" onChange={async e=>{
      const files=Array.from(e.target.files||[]);e.target.value="";
      for(const f of files){
       try{set(await importFont(f));update(fontList())}
       catch{toast.error("字体无效或大于 32 MB")}
      }
   }}/></label>
   <p>点字体名称预览，点使用后应用到正文。</p>
   {list.map(f=><div key={f.id} className="reader-row font-line">
     <button aria-pressed={id===f.id} onClick={()=>preview(f.id)}>{f.name}</button>
     <button onClick={()=>{choose(f.id);set(f.id)}}>{active===f.id?"使用中":"使用"}</button>
     <button onClick={async()=>{
       if(deleting!==f.id){ask(f.id);return}
       await removeFont(f.id);update(fontList());if(f.id===active)choose("Built-in font");
       if(f.id===id)set("sans-serif");ask("");
     }}>{deleting===f.id?"确认删除":"删除"}</button>
   </div>)}
 </>
}
export function SwitchBook({current,exit}:{current:string;exit:()=>void}){
 const [books,set]=useState<Book[]>([]),[query,search]=useState("");
 useEffect(()=>{
   const recent:string[]=config.getAllListConfig("recentBooks")||[];
   const trash=new Set(config.getAllListConfig("deletedBooks"));
   Database.getAllRecords("books").then(rows=>{
     const rank=new Map(recent.map((k,i)=>[k,i]));
     set((rows as Book[]).filter(b=>b.key!==current&&!trash.has(b.key)).sort((a,b)=>(rank.get(a.key)??Infinity)-(rank.get(b.key)??Infinity)));
   });
 },[current]);
 const matches=books.filter(b=>(b.name+" "+b.author).toLowerCase().includes(query.toLowerCase()));
 return <>
   <div className="reader-query"><input placeholder="搜索本机书库" value={query} onChange={e=>search(e.target.value)}/></div>
   <div className="reader-entries">{matches.length?matches.map(b=><button key={b.key} onClick={()=>{
      exit();config.setListConfig(b.key,"recentBooks");
      const ref=b.format.toLowerCase();
      location.replace(location.href.split("#")[0]+"#/"+ref+"/"+b.key+"?title="+encodeURIComponent(b.name)+"&file="+b.key);
      location.reload();
   }}><span>{b.name}　{b.format}</span></button>):<p>没有其他匹配的本地图书。</p>}</div>
 </>
}

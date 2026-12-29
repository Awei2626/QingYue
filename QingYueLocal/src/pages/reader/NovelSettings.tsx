import {useState} from "react";
import db from "localforage";
import {ConfigService as config} from "../../qingyue";
import {checkNovel,defaults,optionsFor} from "./novel";
import toast from "react-hot-toast";
export default function NovelSettings({bookKey,r,apply}:{bookKey:string;r:any;apply:()=>void}){
 const [o,set]=useState(()=>optionsFor(bookKey));
 const [conversion,convert]=useState(config.getReaderConfig("convertChinese")||"");
 const [library,store]=useState<{name:string;rules:string;ads:boolean;repair:boolean}[]>(()=>config.getObjectConfig("library","phoneRules",[]));
 const [name,type]=useState("");
 function update(items:typeof library){store(items);config.setObjectConfig("library",items,"phoneRules")}
 const [pending,lock]=useState(false);
 async function submit(){
   lock(true);
   try{
     const bytes=await db.getItem<ArrayBuffer>(bookKey);
     if(!bytes)throw Error("原文件不可用");
     const result=await checkNovel(bookKey,bytes,o);
     config.setObjectConfig(bookKey,o,"phoneNovel");
     config.setReaderConfig("convertChinese",conversion);
     toast.success("已识别 "+result.parts.length+" 节");
     apply();
   }catch(e){toast.error(e instanceof Error?e.message:"规则有误")}
   finally{lock(false)}
 }
 return <div className="reader-fields">
   <label>文件编码 · {r?.phoneNovel?.encoding?.toUpperCase()||"自动"}<select value={o.encoding} onChange={e=>set({...o,encoding:e.target.value})}>
   {["","utf-8","gb18030","big5","utf-16le","utf-16be"].map(v=><option key={v} value={v}>{v==="gb18030"?"GBK / GB18030":v.toUpperCase()||"自动检测"}</option>)}</select></label>
   <label>简繁转换 · 全局<select value={conversion} onChange={e=>convert(e.target.value)}>
     <option value="">保持原文</option><option value="Traditional To Simplified">转简体</option><option value="Simplified To Traditional">转繁体</option>
   </select></label>
   <label>过滤常见广告和网址<input type="checkbox" checked={o.ads} onChange={e=>set({...o,ads:e.target.checked})}/></label>
   <label>清理异常字符与可逆乱码<input type="checkbox" checked={o.repair} onChange={e=>set({...o,repair:e.target.checked})}/></label>
   <label>清理空行和首尾空格<input type="checkbox" checked={o.clean} onChange={e=>set({...o,clean:e.target.checked})}/></label>
   <label>智能合并错误断行<input type="checkbox" checked={o.merge} onChange={e=>set({...o,merge:e.target.checked})}/></label>
   <label>首行缩进两字<input type="checkbox" checked={o.indent} onChange={e=>set({...o,indent:e.target.checked})}/></label>
   <p>章节标题正则表达式，留空自动识别</p>
   <input maxLength={200} placeholder="例如 ^第[0-9]+章" value={o.pattern} onChange={e=>set({...o,pattern:e.target.value})}/>
   <p>每行一条。单独填写关键词会过滤含它的整行。用「原文=&gt;新文」替换文字。</p>
   <textarea rows={3} maxLength={2000} placeholder={"广告关键词\n錯字=>错字"} value={o.rules} onChange={e=>set({...o,rules:e.target.value})}/>
   <div className="reader-query"><input placeholder="净化规则名称" value={name} maxLength={30} onChange={e=>type(e.target.value)}/><button onClick={()=>{
    if(!name.trim()||library.some(v=>v.name===name.trim()))return toast("请填写不重复的名称");
    update([...library,{name:name.trim(),rules:o.rules,ads:o.ads,repair:o.repair}]);type("");
   }}>保存规则</button></div>
   {library.map((v,i)=><div className="reader-row" key={v.name}><button onClick={()=>{set({...o,rules:v.rules,ads:v.ads,repair:v.repair});toast("规则已载入，应用后生效")}}>{v.name}</button><button onClick={()=>update(library.filter((_,j)=>j!==i))}>删除</button></div>)}
   <p>只调整阅读副本。重新分章可能改变书签与进度定位。</p>
   <div className="reader-choices"><button onClick={()=>{set(defaults);convert("")}}>恢复默认</button><button disabled={pending} onClick={submit}>{pending?"正在分章…":"应用并重排"}</button></div>
 </div>
}

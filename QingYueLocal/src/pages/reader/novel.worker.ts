// Decode and index plain text off the WebView UI thread. Never change the imported bytes.
import type {NovelOptions,Part} from "./novel";
const digits="[零〇两兩一二三四五六七八九十百千万萬壹贰叁拾廿卅0-9０-９]+";
const volume=new RegExp("^(?:正文\\s*)?(?:(?:第\\s*"+digits+"\\s*[卷部]|卷\\s*"+digits+")|(?:volume|book|part)\\s+[ivxlc0-9]+\\b)","i");
const heading=new RegExp("^(?=.{1,85}$)(?:(?:正文\\s*)?第\\s*"+digits+"\\s*[章節节回卷部篇集话話]|卷\\s*"+digits+"|(?:chapter|volume|part|book)\\s+[ivxlc0-9]+\\b|(?:序章|前言|序言|楔子|尾声|尾聲|后记|後記|番外篇?|引子|大结局|终章|外传|外傳)(?:$|[\\s：:（(一二三四五六七八九十0-9·之])|[０-９0-9]{1,5}[、.．]\\s*\\D)","i");
const ad=/^(?:请(?:记住|收藏)本站|手机用户请|本书来自|更多(?:精彩)?(?:小说|电子书)请|关注(?:微信)?公众号|最快更新|最新网址|本章未完.{0,12}点击下一页|新书推荐[:：])|^(?:https?:\/\/|www\.)\S+$/i;
function* rows(data:Uint8Array,encoding:string){
 const decoder=new TextDecoder(encoding),size=256*1024;
 let tail="";
 for(let i=0;i<data.length;i+=size){
   const more=i+size<data.length;
   const block=tail+decoder.decode(data.subarray(i,i+size),{stream:more});
   let start=0;
   for(const m of block.matchAll(/\r\n|\r|\n/g)){
     if(m.index===block.length-1&&more&&m[0]==="\r")break;
     yield block.slice(start,m.index);
     start=m.index!+m[0].length;
   }
   tail=block.slice(start);
   while(tail.length>80000){yield tail.slice(0,80000);tail=tail.slice(80000)}
 }
 if(tail)yield tail;
}
function parse(bytes:ArrayBuffer,o:NovelOptions){
 const data=new Uint8Array(bytes);
 let encoding=o.encoding;
 if(!encoding){
   if(data[0]===255&&data[1]===254)encoding="utf-16le";
   else if(data[0]===254&&data[1]===255)encoding="utf-16be";
   else try{
     const test=new TextDecoder("utf-8",{fatal:true});
     for(let i=0;i<data.length;i+=262144)test.decode(data.subarray(i,i+262144),{stream:i+262144<data.length});
     encoding="utf-8";
   }catch{encoding="gb18030"}
 }
 const regex=o.pattern?new RegExp(o.pattern,"i"):heading;
 const rules=o.rules.split(/\r?\n/).filter(Boolean).map(line=>{
   const at=line.indexOf("=>");
   return at<0?[line]:[line.slice(0,at),line.slice(at+2)];
 }).filter(row=>row[0].trim());
 if(rules.length>100)throw Error("最多添加 100 条规则");
 const parts:Part[]=[];
 let canJoin=false;
 let written=0,total=0,group="";
 const packed=data.byteLength>2*1024*1024&&typeof Blob!=="undefined";
 let title="",lines:string[]=[],length=0,matched=0;
 function flush(){
   if(lines.length||title){
     const body=lines.join("\n");
     const words=(title+body).replace(/\s/g,"").length;
     const isVolume=volume.test(title);
     if(isVolume)group=title;
     parts.push({title,body:packed?new Blob([body]):body,words,start:total,group,isVolume,size:body.length});
     total+=words;
   }
   title="";lines=[];length=0;
 }
 for(let line of rows(data,encoding)){
   if(o.repair){
     line=line.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b\u2060\ufeff]/g,"").replace(/锟斤拷/g,"�");
     if(/[ÃÂäåæçèé][\u0080-\u00bf]/.test(line)&&/^[\u0000-\u00ff]+$/.test(line)){
       try{line=new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(line,c=>c.charCodeAt(0)))}catch{}
     }
   }
   if(o.ads){
     if(ad.test(line.trim()))continue;
     line=line.replace(/(?:https?:\/\/|www\.)[a-z0-9.\/?%_=&+#~:-]+/gi,"");
   }
   if(!line.trim())canJoin=false;
   if(!line.trim()&&!o.clean&&lines.length){lines.push("　");continue}

   for(const [from,to] of rules){
     if(to===undefined){if(line.includes(from)){line="";break}}
     else if(line.includes(from)){
       if(to.length>from.length&&line.length+(line.split(from).length-1)*(to.length-from.length)>1000000)throw Error("替换后的段落过长");
       line=line.replaceAll(from,()=>to);
     }
   }
   const clean=line.trim();
   if(!clean)continue;
   written+=line.length;
   if(written>Math.max(5000000,data.length*4))throw Error("替换后的内容过长");
   if(clean.length<=160&&regex.test(clean)){
     flush();title=clean;matched++;continue;
   }
   if(length>=80000)flush();
   const value=o.clean?clean:line;
   if(o.merge&&canJoin&&lines.length&&!/^[\s“「『—]/.test(line)){
     const last=lines.length-1;
     lines[last]+=(/[A-Za-z]$/.test(lines[last])&&/^[A-Za-z]/.test(value)?" ":"")+value;
   }else lines.push(value);
   canJoin=clean.length>=8&&!/[。！？；：…!?;:.”」』）)]$/.test(clean);
   length+=value.length;
 }
 flush();
 if(!parts.length)throw Error("没有可读正文，请检查过滤规则");
 if(o.pattern&&!matched)throw Error("规则没有匹配章节，请修改或留空");
 return {parts,encoding,total};
}
self.onmessage=({data})=>{
 try{self.postMessage(parse(data.bytes,data.options))}
 catch(e){self.postMessage({error:e instanceof Error?e.message:"解析失败"})}
};

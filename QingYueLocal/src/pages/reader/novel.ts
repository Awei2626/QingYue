import {ConfigService as config} from "../../qingyue";
import toast from "react-hot-toast";
export interface NovelOptions{encoding:string;pattern:string;rules:string;ads:boolean;repair:boolean;merge:boolean;clean:boolean;indent:boolean}
export interface Part{title:string;body:string|Blob;words:number;start:number;group:string;isVolume:boolean;size:number}
export const readBody=async(p:Part)=>typeof p.body==="string"?p.body:p.body.text();
interface Parsed{parts:Part[];encoding:string;total:number}
export const defaults:NovelOptions={encoding:"",pattern:"",rules:"",ads:false,repair:false,merge:false,clean:true,indent:true};
export const optionsFor=(key:string):NovelOptions=>({...defaults,...config.getObjectConfig(key,"phoneNovel",{})});
function index(bytes:ArrayBuffer,options:NovelOptions){
 return new Promise<Parsed>((resolve,reject)=>{
   const worker=new Worker(new URL("./novel.worker.ts",import.meta.url),{type:"module"});
   const timeout=setTimeout(()=>fail("分章超时，请简化规则"),Math.max(15000,bytes.byteLength/1024));
   function end(){clearTimeout(timeout);worker.terminate()}
   function fail(s:string){end();reject(Error(s))}
   worker.onmessage=e=>{end();e.data.error?reject(Error(e.data.error)):resolve(e.data)};
   worker.onerror=()=>fail("后台分章失败");
   worker.postMessage({bytes,options});
 });
}
let cached:{id:string;result:Parsed}|undefined;
const idFor=(key:string,options:NovelOptions)=>key+JSON.stringify(options);
export function releaseNovel(){if(cached&&cached.result.total>12000000)cached=undefined}
export async function checkNovel(key:string,bytes:ArrayBuffer,options:NovelOptions){
 const result=await index(bytes,options);
 cached={id:idFor(key,options),result};
 return result;
}
const escapeText=(s:string)=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
export async function attachNovel(r:any,key:string,bytes:ArrayBuffer){
 const options=optionsFor(key);
 try{
   const {parts,encoding,total}=cached?.id===idFor(key,options)?cached.result:await checkNovel(key,bytes,options);
   const urls=new Map<number,string>();
   const toc=parts.map((p,i)=>({label:escapeText(p.title||(parts.length===1?"正文":"第 "+(i+1)+" 段")),href:"title"+i}));
   const sections=parts.map((p,i)=>({
     id:i,size:p.size+p.title.length,
     async load(){
       if(!urls.has(i)){
         const html=(p.title?"<h1>"+escapeText(p.title)+"</h1>":"")+"<p>"+escapeText(await readBody(p)).replaceAll("\n","</p><p>")+"</p>";
         urls.set(i,URL.createObjectURL(new Blob([html],{type:"text/html"})));
         if(urls.size>8){
           const oldest=urls.keys().next().value!;
           URL.revokeObjectURL(urls.get(oldest)!);urls.delete(oldest);
         }
       }
       return urls.get(i);
     },
     unload(){}
   }));
   const resolve=(href:string)=>({index:Number(href.slice(5))});
   r.book={sections,toc,getCover:()=>"",rendition:{layout:"pre-paginated"},resolveHref:resolve,resolveHrefIndex:resolve,
     splitTOCHref:(href:string)=>[href,null],getTOCFragment:(doc:Document)=>doc.documentElement};
   const initial=config.getObjectConfig(key,"recordLocation",{});
   r.phoneNovel={parts,encoding,total,initial,preload(i:number){if(sections[i]&&!urls.has(i))void sections[i].load().catch(()=>{})},dispose(){urls.forEach(url=>URL.revokeObjectURL(url));urls.clear()}};
 }catch(e){toast.error(e instanceof Error?e.message:"无法分章，使用原版解析")}
}

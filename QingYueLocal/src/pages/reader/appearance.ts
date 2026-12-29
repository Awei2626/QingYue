import {get,save,displayPrefs} from "./readingPrefs";
import db from "localforage";

import {optionsFor} from "./novel";
import Book from "../../models/Book";
import {getIframeDoc} from "../../utils/reader/docUtil";
import {ConfigService as config} from "../../qingyue";
const imageKey="phone:wall";
let wall="";
export type LocalFont={id:string;name:string};
export function fontList():LocalFont[]{
 const list=config.getObjectConfig("list","phoneFonts",null);
 if(list)return list;
 return get("phoneFontName")?[{id:"PhoneLocal",name:get("phoneFontName")}]:[];
}
const fontKey=(id:string)=>id==="PhoneLocal"?"phone:font":"phone:font:"+id;
const faces=new Map<string,FontFace>();
export async function previewFont(id:string){
 if(!faces.has(id)){
   const bytes=await db.getItem<ArrayBuffer>(fontKey(id));
   if(!bytes)throw Error("字体文件不存在");
   const face=await new FontFace(id,bytes).load();
   faces.set(id,face);document.fonts.add(face);
 }
 return faces.get(id)!;
}
export async function removeFont(id:string){
 await db.removeItem(fontKey(id));
 config.setObjectConfig("list",fontList().filter(v=>v.id!==id),"phoneFonts");
 const face=faces.get(id);if(face)document.fonts.delete(face);faces.delete(id);
}
export async function importFont(file:File){
 if(!/\.(ttf|otf)$/i.test(file.name)||file.size>32*1024*1024)throw Error("请选择 32 MB 以内的 TTF 或 OTF 字体");
 const id="PhoneLocal"+Date.now(),bytes=await file.arrayBuffer();
 const face=await new FontFace(id,bytes).load();
 await db.setItem(fontKey(id),bytes);
 config.setObjectConfig("list",[...fontList(),{id,name:file.name}],"phoneFonts");
 faces.set(id,face);document.fonts.add(face);
 return id;
}
export async function wallpaper(file?:File){
 if(!file){
   await db.removeItem(imageKey);wall="";save("phoneWall","no");return;
 }
 const img=await createImageBitmap(file);
 try{
   const canvas=document.createElement("canvas");
   const scale=Math.min(1,1800/Math.max(img.width,img.height));
   canvas.width=img.width*scale;canvas.height=img.height*scale;
   canvas.getContext("2d")!.drawImage(img,0,0,canvas.width,canvas.height);
   const data=canvas.toDataURL("image/jpeg",.86);
   await db.setItem(imageKey,data);wall=data;save("phoneWall","yes");
 }finally{img.close()}
}
export async function decorate(book:Book,fixed:boolean){
 const host=document.querySelector<HTMLElement>(".phone-reading");
 if(!host)return;
 const useImage=get("phoneWall")==="yes"&&!fixed;
 if(useImage&&!wall)wall=await db.getItem<string>(imageKey)||"";
 const image=useImage&&!!wall;
 const v=displayPrefs();
 const texture=fixed?0:v.texture;
 host.dataset.paper=String(texture);
 host.style.setProperty("--blur",v.blur+"px");
 host.style.setProperty("--zoom",String(v.zoom/100));
 host.style.setProperty("--origin",v.x+"% "+v.y+"%");
 host.style.setProperty("--texture",image?'url("'+wall+'")':"none");
 host.classList.toggle("has-wall",image||!!texture);
 if(fixed)return;
 const id=get("fontFamily");
 const own=fontList().some(f=>f.id===id)&&/^PhoneLocal\d*$/.test(id);
 const face=own?await previewFont(id):null;
 for(const doc of getIframeDoc(book)){
   if(!doc?.head)continue;
   if(own&&face)doc.fonts.add(face);
   const style=doc.getElementById("phone-look")||doc.head.appendChild(doc.createElement("style"));
   style.id="phone-look";
   const indent=v.indent>=0?v.indent:book.format==="TXT"?(optionsFor(book.key).indent?2:0):null;
   style.textContent="p{margin-block:"+Number(get("paraSpacing")||0)+"px!important;letter-spacing:"+Number(get("letterSpacing")||0)+"px!important}"+(image||texture?"html,body,main,section,article,p,div{background-color:transparent!important}":"")+
    (own?"body,body *:not(code,pre){font-family:"+id+"!important}":"")+
    (indent!==null?"p{text-indent:"+indent+"em!important}":"")+
    (v.weight?"body p,body p span{font-weight:"+v.weight+"!important}":"")+
    (v.ink<100?"body p{opacity:"+v.ink/100+"!important}":"")+
    "body h1,body h2,body h3,body h1 span,body h2 span,body h3 span{"+
    (v.titleSize?"font-size:"+v.titleSize+"px!important;":"")+
    (v.titleFont?"font-family:"+["","sans-serif","serif","monospace"][v.titleFont]+"!important;":"")+
    (v.titleAlign?"text-align:"+["","left","center","right"][v.titleAlign]+"!important;":"")+"}";
 }
}

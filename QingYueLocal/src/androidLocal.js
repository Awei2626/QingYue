import db from "localforage";
import {ConfigService as config} from "./qingyue";
if(!config.getReaderConfig("lang")) config.setReaderConfig("lang","zhCN");
if(!config.getReaderConfig("isCollapsed")) config.setReaderConfig("isCollapsed","yes");
const meta=document.querySelector('meta[name=viewport]');
function layout(){
  meta.content=sessionStorage.getItem("classicShelf")==="yes" && location.hash.includes("/manager") ? "width=720, initial-scale="+Math.min(1,screen.width/720) : "width=device-width, initial-scale=1";
}
layout();addEventListener("hashchange",layout);
const chunk=98304;
async function exportLocal(port,transfer){
  const ask=data=>new Promise((resolve,reject)=>{
    port.onmessage=e=>e.data.startsWith("!")?reject(Error(e.data.slice(1))):resolve(e.data);
    port.postMessage(data);
  });
  async function put(name,data){
    await ask("put "+name);
    for(let i=0;i<data.length;i+=chunk){
      let s="";
      for(let j=i;j<Math.min(i+chunk,data.length);j+=8192)
        s+=String.fromCharCode(...data.subarray(j,j+8192));
      await ask("data "+btoa(s));
    }
    await ask("send");
  }
  const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)),b=>b.toString(16).padStart(2,"0")).join("");
  const names=["books","notes","bookmarks"];
  const local={};
  for(const name of names) local[name]=(await db.getItem(name))||[];
  const index="QingYue-v1.json";
  if(config.getItem("isUseLocal")==="yes") throw Error("当前使用旧版外部书库，请保留原目录和授权");
  if(transfer){
    const key=sessionStorage.getItem("shelfTransfer");
    sessionStorage.removeItem("shelfTransfer");
    const book=local.books.find(b=>b.key===key);
    if(!book)throw Error("图书不存在");
    const file=await db.getItem(key);
    if(!file)throw Error("没有找到本机原文件");
    return put(book.name+"."+book.format.toLowerCase(),new Uint8Array(file instanceof Blob?await file.arrayBuffer():file));
  }
  const deleted=new Set(config.getAllListConfig("deletedBooks")||[]);
  local.books=local.books.filter(b=>!deleted.has(b.key));
  for(const n of ["bookmarks","notes"])local[n]=local[n].filter(r=>!deleted.has(r.bookKey));
  if(!local.books.length) throw Error("书架为空");
  const hashes=[];
  for(const [i,b] of local.books.entries()){
    await ask("status 正在备份 "+(i+1)+"/"+local.books.length);
    const file=await db.getItem(b.key);
    if(!file) throw Error("缺少本地文件 "+b.name);
    const data=new Uint8Array(file instanceof Blob?await file.arrayBuffer():file);
    const hash=await digest(data);
    await put(b.name+"."+b.format.toLowerCase(),data);
    hashes.push(hash);
  }
  const positions=Object.fromEntries(Object.entries(config.getAllObjectConfig("recordLocation")||{}).filter(([k])=>!deleted.has(k)));
  await put(index,new TextEncoder().encode(JSON.stringify({...local,hashes,positions})));
  port.postMessage("done");
}
addEventListener("message",e=>{
  if(e.source||!e.ports.length||!["book-transfer","local-backup"].includes(e.data))return;
  const port=e.ports[0];
  exportLocal(port,e.data==="book-transfer").catch(err=>port.postMessage("error "+err.message));
});




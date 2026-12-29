import {defaults21,DisplayPrefs} from "./displayRules";
import {ConfigService as config} from "../../qingyue";
const readerWindow=window as Window & {currentBookKey?:string};
const localKeys=["phoneInset","phoneTop","phoneBottom","phoneCustom","phoneDay","phonePaper","phoneInk","phoneEffect","phoneTap","phoneEdge","phoneInterval","phoneRate","phoneWall","phoneDisplay","phoneLightLayout","phoneDarkLayout"];
const fields=["fontFamily","fontSize","lineHeight","letterSpacing","paraSpacing","backgroundColor","textColor",...localKeys.slice(0,7)];
export const independent=(key:string)=>config.getAllListConfig("seperateStyleBooks").includes(key);
export function get(key:string){
 const book=readerWindow.currentBookKey;
 if(book&&localKeys.includes(key)&&independent(book)){
   return config.getObjectConfig(book,"seperateStyleConfig",{})[key]??config.getReaderConfig(key);
 }
 return config.getReaderConfig(key);
}
export function save(key:string,value:string|number){
 const book=readerWindow.currentBookKey;
 if(book&&localKeys.includes(key)&&independent(book)){
   const data=config.getObjectConfig(book,"seperateStyleConfig",{});
   config.setObjectConfig(book,{...data,[key]:String(value)},"seperateStyleConfig");
 }else config.setReaderConfig(key,String(value));
}
export function separate(key:string){
 if(independent(key)){
   config.deleteListConfig(key,"seperateStyleBooks");
   readerWindow.currentBookKey="";
 }else{
   const base=JSON.parse(config.getItem("readerConfig")||"{}");
   const original=config.getObjectConfig(key,"seperateStyleConfig",{});
   const keys=[...fields,...localKeys,"readerMode","pdfReaderMode","scale","isIndent","textAlign","convertChinese","margin","pageGap","isBold","isItalic","textOrientation"];
   const copy=Object.fromEntries(keys.map(k=>[k,base[k]??""]));
   config.setObjectConfig(key,{...copy,...original},"seperateStyleConfig");
   config.setListConfig(key,"seperateStyleBooks");readerWindow.currentBookKey=key;
 }
}
export type Profile={name:string;values:Record<string,string>};
export const profiles=():Profile[]=>config.getObjectConfig("layouts","phoneProfiles",[]);
export function storeProfiles(items:Profile[]){config.setObjectConfig("layouts",items,"phoneProfiles")}
export const profile=(name:string):Profile=>({name,values:Object.fromEntries(fields.map(k=>[k,get(k)||""]))});
export function applyProfile(p:Profile){for(const k of fields)save(k,p.values[k]||"")}
export function rememberPlace(key:string,pos:any){
 if(!pos||!Object.keys(pos).length)return;
 const history=places(key);
 const entry={...pos,visitedAt:Date.now()};
 if(history[0]?.chapterDocIndex===pos.chapterDocIndex&&history[0]?.percentage===pos.percentage&&history[0]?.page===pos.page)return;
 config.setObjectConfig(key,[entry,...history].slice(0,20),"phoneHistory");
}
export const places=(key:string):any[]=>config.getObjectConfig(key,"phoneHistory",[]);
export function displayPrefs():DisplayPrefs{
 try{return {...defaults21,...JSON.parse(get("phoneDisplay")||"{}")}}
 catch{return {...defaults21}}
}

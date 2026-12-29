import {displayPrefs} from "./readingPrefs";
import {DisplayControls,Slider,BoundsFrame} from "./DisplayControls";
import {atNight,preset,DisplayPrefs} from "./displayRules";
import {PageOptions,LocalFonts,SwitchBook,layout,formatTime} from "./ReaderTools";
import {continuous,chapterPlace,alignChapter} from "./continuous";
import db from "localforage";
import {ChapterBrowser} from "./ChapterBrowser";
import {get,save,independent,separate,rememberPlace,places,profile,profiles,storeProfiles,applyProfile} from "./readingPrefs";
import {readGrid,defaultGrid,gridOptions,leafTurn,cancelLeaf} from "./phone";
import BookSearch from "./BookSearch";
import NovelSettings from "./NovelSettings";
import {decorate,wallpaper} from "./appearance";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import toast from "react-hot-toast";
import {ConfigService as config} from "../../qingyue";
import {useAppStore} from "../../store/useAppStore";
import {useLatest} from "../../utils/hooks/useLatest";
import {isPaginatedBook} from "../../utils/common";
import {getIframeDoc} from "../../utils/reader/docUtil";
import Database from "../../utils/storage/databaseService";
import Bookmark from "../../models/Bookmark";
import {bindPhoneTouch,display,previewTurn} from "./phone";
import "./mobileReader.css";

const paths={
 search:"M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6",
 back:"M15 5l-7 7 7 7", close:"M6 6l12 12M6 18L18 6",
 bookmark:"M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4Z",
 toc:"M3 5h1M3 12h1M3 19h1M8 5h13M8 12h13M8 19h13",
 type:"M3 19L9 5l6 14M5 14h8M16 13q5-3 5 1v5m0-4q-6 0-5 3t5-1",
 sun:"M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0",
 moon:"M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z",
 prev:"M5 5v14M18 5l-8 7 8 7", next:"M19 5v14M6 5l8 7-8 7",
 options:"M3 6h4m4 0h10M3 18h10m4 0h4M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
 trash:"M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"
};
function Icon({name,fill=false}:{name:keyof typeof paths;fill?:boolean}){
 return <svg width="23" height="23" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill={fill?"currentColor":"none"} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}
const themes=[
 ["纯白","#ffffff","#262a29"],["羊皮纸","#f6ecd6","#483c2c"],
 ["护眼","#dfeddf","#243c33"],["夜间","#182321","#c3cec7"]
];
const fonts=[["原书","Built-in font"],["黑体","sans-serif"],["宋体","serif"],["等宽","monospace"]];
type Pane="detail"|"turn"|"bounds"|"books"|"page"|"fonts"|"profiles"|"gesture"|"history"|"find"|"novel"|"main"|"toc"|"type"|"sun"|"options"|"closed";
const percent=(n:any)=>Math.max(0,Math.min(100,(Number(n)||0)*100));
function samePlace(b:Bookmark,pos:any){
 try{
   const data=JSON.parse(b.cfi);
   return data.chapterDocIndex===pos.chapterDocIndex && data.page===pos.page &&
     (data.cfi && pos.cfi ? data.cfi===pos.cfi : Math.abs(percent(data.percentage)-percent(pos.percentage))<0.00001);
 }catch{return false}
}

export default function MobileReader(){
 const book=useAppStore(s=>s.book.currentBook);
 const html=useAppStore(s=>s.reader.htmlBook);
 const marks=useAppStore(s=>s.reader.bookmarks).filter(b=>b.bookKey===book.key);
 const fixed=isPaginatedBook(book);
 const r=html?.key===book.key?html.rendition:null;
 const chapters=r?html.flattenChapters||[]:[];
 const [pane,setPane]=useState<Pane>("closed");
 const [showMarks,setMarks]=useState(false);
 const [position,locate]=useState<any>(()=>config.getObjectConfig(book.key,"recordLocation",{}));
 const [pages,setPages]=useState("");
 const [seek,slide]=useState<number|null>(null);
 const [theme,choose]=useState(()=>get("phoneCustom")==="yes"?4:Math.max(0,themes.findIndex(t=>t[1]===get("backgroundColor"))));
 const [size,setSize]=useState(Number(get("fontSize"))||18);
 const [line,setLine]=useState(Number(get("lineHeight"))||1.75);
 const [font,setFont]=useState(get("fontFamily")||"Built-in font");
 const [inset,setInset]=useState(Number(get("phoneInset"))||20);
 const [brightness,light]=useState(Number(get("phoneLight")||-1));
 const [awake,wake]=useState(get("phoneAwake")==="yes");
 const [volume,keys]=useState(get("phoneVolume")==="yes");
 const [hint,showHint]=useState(get("phoneHint")!=="yes");
 const mode=useAppStore(s=>s.reader.readerMode);
 const [effect,setEffect]=useState(get("phoneEffect")||"slide");
 const [edge,setEdge]=useState(Number(get("phoneEdge"))||30);
 const [tap,setTap]=useState(get("phoneTap")||"normal");
 const [auto,setAuto]=useState(false);
 const scroll=mode==="scroll";
 const [interval,seconds]=useState(Number(get("phoneInterval"))||15);
 const [rate,speed]=useState(Number(get("phoneRate"))||30);
 const [clock,tick]=useState(new Date());
 const [battery,charge]=useState("");
 const [wall,showWall]=useState(get("phoneWall")==="yes");
 const [custom,paint]=useState([get("phonePaper")||"#edf1fa",get("phoneInk")||"#28334e"]);

 const palette=theme===4?["自定义",get("phonePaper")||custom[0],get("phoneInk")||custom[1]]:themes[theme];
 const [rev,change]=useState(0);
 const [edition,reindex]=useState(0);
 function chooseFont(value:string){
   setFont(value);save("fontFamily",value==="Built-in font"?"":value);refresh();
 }
 async function loadFile(file:File|undefined,kind:string){
   if(!file)return;
   try{
     {await wallpaper(file);showWall(true);change(n=>n+1)}
   }catch(e){toast.error(kind==="font"?"字体无法加载，请选择 32 MB 以内的 TTF 或 OTF":"无法读取这张图片")}
 }
 function switchMode(value:string){
   if(mode===value)return;
   setAuto(false);record();
   save(fixed?"pdfReaderMode":"readerMode",value);
   config.deleteListConfig(book.key,"autoReadingBooks");
   useAppStore.getState().handleReaderMode(value);refresh();
 }
 function customTheme(){
   if(custom[0]===custom[1])return toast.error("请使用不同的文字色与背景色");
   save("phonePaper",custom[0]);save("phoneInk",custom[1]);color(4);change(n=>n+1);
 }
 const [immersive,fullscreen]=useState(get("phoneImmersive")==="yes");
 const [,updatePrefs]=useState(0);
 const [grid,setGrid]=useState(readGrid);
 const [name,typeName]=useState("");
 const [transition,showChapter]=useState("");
 const [remaining,estimate]=useState("");
 const lastChapter=useRef("");
 const [paragraph,space]=useState(Number(get("paraSpacing"))||0);
 const [letter,track]=useState(Number(get("letterSpacing"))||0);
 const [top,topMargin]=useState(Number(get("phoneTop"))||41);
 const [bottom,bottomMargin]=useState(Number(get("phoneBottom"))||39);
 const history=places(book.key);
 const layouts=profiles();
 const enabled=(key:string)=>get("gesture_"+key)==="yes";
 function flag(key:string){save("gesture_"+key,enabled(key)?"no":"yes");updatePrefs(n=>n+1)}
 function reload(){record();location.reload()}
 function rewind(index=0){
   setUndo(false);
   const data=places(book.key);
   if(!data[index])return toast("还没有跳转记录");
   void move(async()=>{
     await r.goToPosition(JSON.stringify(data[index]));
     await alignChapter(r,data[index]);
     config.setObjectConfig(book.key,data.slice(index+1),"phoneHistory");updatePrefs(n=>n+1);
   });close();
 }
 function navigate(fn:()=>Promise<any>){
   if(!r||busy.current)return;
   const from=chapterPlace(r,r.getPosition());
   rememberChapter(from);rememberPlace(book.key,from);updatePrefs(n=>n+1);void move(fn);
 }
 function zone(i:number){
   const next=[...grid];next[i]=(next[i]+1)%gridOptions.length;
   if(!next.includes(1))return toast("请保留一个菜单区域");
   setGrid(next);config.setObjectConfig("zones",next,"phoneGestures");setTap("grid");save("phoneTap","grid");
 }
 function newProfile(){
   const title=name.trim();
   if(!title||layouts.some(p=>p.name===title))return toast("请输入未使用的方案名");
   storeProfiles([...layouts,profile(title)]);typeName("");toast.success("排版方案已保存");
 }
 useEffect(()=>{
   if(!transition)return;
   const id=setTimeout(()=>showChapter(""),1050);return ()=>clearTimeout(id);
 },[transition]);
 const busy=useRef(false);
 const layoutAnchor=useRef<any>(null);
 const pendingTurns=useRef<number[]>([]);
 const writing=useRef(false);
 const redraw=useRef<number | undefined>(undefined);
 const activeMark=marks.find(b=>samePlace(b,position));
 const chapterLabel=(label:string,index:number)=>{
   if(fixed && String(label)===String(index))return "第 "+(index+1)+" 页";
   return label||book.name;
 };
 const title=chapterLabel(position.chapterTitle,Number(position.chapterDocIndex));
 const current=chapters.findIndex((c:any)=>position.chapterHref?c.href===position.chapterHref:c.label===position.chapterTitle);
 const pct=percent(position.percentage);
 const night=theme===3;
 const [page,setPage]=useState(layout);
 const [prefs,putPrefs]=useState(displayPrefs);
 function update(delta:Partial<DisplayPrefs>){
   const next={...prefs,...delta};
   putPrefs(next);save("phoneDisplay",JSON.stringify(next));
   if(["titleSize","titleAlign","titleFont","indent","weight","split","right"].some(k=>k in delta))refresh();
 }
 const quick={size,line,paragraph,letter,inset,top,bottom};
 function applyType(t:typeof quick){
   setSize(t.size);setLine(t.line);space(t.paragraph);track(t.letter);
   setInset(t.inset);topMargin(t.top);bottomMargin(t.bottom);
   save("fontSize",t.size);save("lineHeight",t.line);save("paraSpacing",t.paragraph);save("letterSpacing",t.letter);
   save("phoneInset",t.inset);save("phoneTop",t.top);save("phoneBottom",t.bottom);refresh();
 }
 function swapLayout(){
   const {split,right,indent,weight,ink,titleSize,titleFont,titleAlign,folioSize,folioAlpha,folioColor}=prefs;
   const current=night?"phoneDarkLayout":"phoneLightLayout";
   save(current,JSON.stringify({quick,font,details:{split,right,indent,weight,ink,titleSize,titleFont,titleAlign,folioSize,folioAlpha,folioColor}}));
   const other=get(night?"phoneLightLayout":"phoneDarkLayout");
   if(other){
     const saved=JSON.parse(other);
     applyType(saved.quick);chooseFont(saved.font);update(saved.details);
   }
 }
 const scheduled=atNight(clock.toTimeString().slice(0,5),prefs.start,prefs.end);
 useEffect(()=>{
   if(prefs.schedule&&prefs.start!==prefs.end&&scheduled!==night)toggleNight();
 },[scheduled,prefs.schedule,prefs.start,prefs.end]);
 const right=prefs.split?prefs.right:inset;
 const limit=Math.round(innerWidth*(100-page.width)/200);
 function adjust(i:number,n:number){
   if(i===1&&prefs.split){update({right:n});return}
   if(i<2){setInset(n);save("phoneInset",n)}
   else if(i===2){topMargin(n);save("phoneTop",n)}
   else{bottomMargin(n);save("phoneBottom",n)}
   refresh();
 }
 const styles=[["slide","滑动"],["cover","覆盖"],["flip","仿真"],["none","无动画"]];
 const effectControl=<div className="reader-choices">{styles.map(([id,label])=>
   <button key={id} aria-pressed={effect===id} onClick={()=>{save("phoneEffect",id);setEffect(id)}}>{label}</button>)}</div>;
 const showPreview=["detail","type","sun","bounds"].includes(pane);
 const [bookTime,timeLeft]=useState("");
 const [undo,setUndo]=useState(false);
 const previewing=useRef(false);
 const undoTimer=useRef(0);
 const part=r?.phoneNovel?.parts[Number(position.chapterDocIndex)];
 const previewChapter=seek===null?null:chapters[Math.min(chapters.length-1,Math.floor(chapters.length*seek/100))];
 const folio=["",title,book.name,clock.toTimeString().slice(0,5),battery&&"电量 "+battery,pages,Math.round(pct)+"%",remaining,bookTime,part?part.words+" 字":"",part?r.phoneNovel.total+" 字":"",clock.toTimeString().slice(0,5)+"　"+battery];
 const slots=(start:number)=>page.slots.slice(start,start+3).map((k,i)=><span key={i}>{folio[k]}</span>);
 function changePage(next:typeof page){
   if(next.width!==page.width)refresh();
   setPage(next);
 }
 const placeKey=(n:number)=>"phone:place:"+book.key+":"+n;
 function rememberChapter(p:any){
   if(!r?.phoneNovel||p?.chapterDocIndex==null||previewing.current)return;
   void db.setItem(placeKey(Number(p.chapterDocIndex)),{...chapterPlace(r,p)});
 }
 async function goChapter(c:any){
   const previous=await db.getItem<any>(placeKey(Number(c.index)));
   navigate(async()=>{
     if(previous?.chapterTitle!==c.label)return r.goToChapter(c.index,c.href,c.label);
     await r.goToPosition(JSON.stringify(previous));
     await alignChapter(r,previous);
   });
   close();
 }
 useEffect(()=>continuous(r),[r]);
 useEffect(()=>{
   if(!r?.phoneNovel)return;
   const initial=layoutAnchor.current||r.phoneNovel.initial;
   const timer=setTimeout(()=>{if(!busy.current)void alignChapter(r,initial)},layoutAnchor.current?100:310);
   return ()=>clearTimeout(timer);
 },[r]);
 useEffect(()=>()=>clearTimeout(undoTimer.current),[]);



 function record(){
   if(!r)return;
   const pos=chapterPlace(r,r.getPosition());
   if(pos && Object.keys(pos).length){
     rememberChapter(pos);
     config.setObjectConfig(book.key,pos,"recordLocation");
     locate({...pos});
   }
 }
 function refresh(){
   clearTimeout(redraw.current);
   // Anchor all reflows in a settings session to the same chapter fraction.
   if(r?.phoneNovel&&(!layoutAnchor.current||pane==="closed"))layoutAnchor.current=chapterPlace(r,r.getPosition());
   redraw.current=window.setTimeout(()=>{
     if(layoutAnchor.current)config.setObjectConfig(book.key,layoutAnchor.current,"recordLocation");
     useAppStore.getState().book.renderBookFunc();
   },200);
 }
 function color(i:number){
   if(!fixed&&prefs.independentNight&&night!==(i===3))swapLayout();
   choose(i);save("phoneCustom",i===4?"yes":"no");
   const colors=i===4?["自定义",get("phonePaper"),get("phoneInk")]:themes[i];
   save("backgroundColor",colors[1]);save("textColor",colors[2]);
   if(i!==3)save("phoneDay",i);
   useAppStore.getState().handleBackgroundColor(colors[1]);
   refresh();
 }
 function toggleNight(){color(night?Number(get("phoneDay"))||0:3)}
 function close(){setPane("closed");slide(null)}
 function leave(){
   record();
   document.title="轻阅";
   location.hash="#/manager/home";
 }
 async function move(fn:()=>Promise<any>){
   if(!r||busy.current)return;
   layoutAnchor.current=null;
   busy.current=true;
   try{await fn();record()}catch{toast.error("暂时无法跳转到此位置")}
   finally{busy.current=false}
 }
 async function mark(remove?:Bookmark){
   if(!r||writing.current)return;
   writing.current=true;
   try{
     if(remove){
       await Database.deleteRecord(remove.key,"bookmarks");
       toast.success("已移除书签");
     }else{
       const p=r.getPosition();
       if(!p)return;
       const text=p.text || (await r.visibleText?.())?.join(" ") || title;
       await Database.saveRecord(new Bookmark(book.key,JSON.stringify(p),String(text).trim().slice(0,150),String(p.percentage??0),chapterLabel(p.chapterTitle,Number(p.chapterDocIndex))),"bookmarks");
       locate({...p});
       toast.success("已添加书签");
     }
     useAppStore.getState().handleFetchBookmarks();
   }catch{toast.error("书签保存失败")}
   finally{writing.current=false}
 }
 const actions=useLatest({
   layout:()=>({...page,edges:prefs.edges,shadow:prefs.shadow,distance:prefs.distance}),
   async preview(dir:number){
     if(!r||busy.current||scroll||previewing.current)return;
     layoutAnchor.current=null;
     const from={...chapterPlace(r,r.getPosition())};
     previewing.current=true;
     try{
       const forward=(dir>0)!==(r.revertDirection==="yes");
       await (forward?r.next():r.prev());
       return async()=>{
         try{await r.goToPosition(JSON.stringify(from));await alignChapter(r,from);record()}
         finally{previewing.current=false}
       };
     }catch{previewing.current=false;return}
   },
   canTap(){return pane==="closed"&&!!r&&!useAppStore.getState().viewArea.isOpenMenu},
   ready(){return pane==="closed"&&!!r&&!busy.current&&!useAppStore.getState().viewArea.isOpenMenu},
   scroll:()=>scroll,enabled,effect:()=>effect,level:()=>brightness<0?50:brightness,
   light(value:number){light(value);save("phoneLight",value)},
   action(id:number){
     if(id<=2)(window as any).readerTurn?.(id-1);
     if(id===3){setMarks(false);setPane("toc")}
     if(id===4)void mark(activeMark);
     if(id===5)toggleNight();
     if(id===6)rewind();
   },
   turn(direction:number,rapid=false){
     if(useAppStore.getState().viewArea.isOpenMenu || useAppStore.getState().reader.isAnnotationOpen)return false;
     showHint(false);
     if(pane!=="closed"){close();return true}
     if(!direction){
       layoutAnchor.current=r?.phoneNovel?chapterPlace(r,r.getPosition()):null;
       setPane("main");return true
     }
     if(!r)return false;
     if(busy.current){if(!rapid&&pendingTurns.current.length<4)pendingTurns.current.push(direction);return true}
     const reverse=r.revertDirection==="yes";
     const forward=(direction>0)!==reverse;
     void move(async()=>{
       const run=()=>forward?r.next():r.prev();
       if(scroll||rapid||effect==="none")await run();else try{await leafTurn(run,direction,effect)}finally{previewing.current=false}
     }).then(()=>{
       const next=pendingTurns.current.shift();
       if(next&&actions.current.ready())actions.current.turn(next);
       else pendingTurns.current=[];
     });
     return true;
   },
   back(){
     if(pane==="closed")leave();
     else if(pane==="main")close();
     else setPane(pane==="bounds"||pane==="detail"?"type":pane==="turn"?"options":"main");
     return true;
   }
 });
 useEffect(()=>{
   const update=(e:Event)=>charge((e as CustomEvent).detail+"%");
   window.addEventListener("phoneBattery",update);
   const id=setInterval(()=>tick(new Date()),30000);
   return ()=>{clearInterval(id);window.removeEventListener("phoneBattery",update)};
 },[]);
 useEffect(()=>{
   if(!auto||!r||pane!=="closed")return;
   let id=0;
   function stop(){
     clearInterval(id);
     if(scroll){r.autoScroll?.(0,"no");r.autoScrollPDF?.("no")}
   }
   function start(){
     stop();
     if(document.hidden)return;
     if(scroll){
       r.autoScroll?.(rate/60,"yes");
       if(fixed)r.autoScrollPDF?.("yes");
     }else id=window.setInterval(()=>{if(percent(r.getPosition()?.percentage)>=100)setAuto(false);else actions.current.turn(1)},interval*1000);
   }
   start();document.addEventListener("visibilitychange",start);
   return ()=>{stop();document.removeEventListener("visibilitychange",start)};
 },[r,pane,auto,interval,rate,scroll,fixed]);
 useEffect(()=>{
   if(!r)return;
   const apply=()=>{void decorate(book,fixed).catch(()=>toast.error("无法加载本地样式"))};
   apply();r.on("rendered",apply);
   return ()=>r.off?.("rendered",apply);
 },[r,rev,wall,fixed,font,prefs]);
 useLayoutEffect(()=>{
   const host=document.querySelector<HTMLElement>(".phone-reading");
   if(!host)return;
   host.classList.toggle("phone-fixed",fixed);
   host.classList.toggle("phone-night",night);
   host.style.setProperty("--paper",palette[1]);
   host.style.setProperty("--print",palette[2]);
   host.style.setProperty("--top",top+"px");host.style.setProperty("--bottom",bottom+"px");
   host.style.setProperty("--inset",fixed?"4px":"max("+inset+"px, "+(100-page.width)/2+"%)");
   host.style.setProperty("--right",fixed?"4px":"max("+right+"px, "+(100-page.width)/2+"%)");
   host.style.setProperty("--folio-color",prefs.folioColor||"var(--print)");
   host.style.setProperty("--folio-size",prefs.folioSize+"px");
   host.style.setProperty("--folio-alpha",String(prefs.folioAlpha/100));
   host.style.setProperty("--opacity",(100-page.opacity)+"%");
 },[fixed,theme,inset,rev,top,bottom,page,prefs]);
 useEffect(()=>{
   display({orientation:page.orientation,immersive,brightness,awake:awake||auto,volume,color:palette[1]});
 },[immersive,brightness,awake,volume,theme,auto,clock,rev,page.orientation]);
 useEffect(()=>{
   const w=window as any;
   w.readingGesture=new Proxy({},{get:(_,k)=>(actions.current as any)[k]});
   w.readerBack=()=>actions.current.back();
   w.readerTurn=(dir:number)=>actions.current.turn(dir);
   bindPhoneTouch(document);
   const timer=window.setTimeout(()=>{showHint(false);save("phoneHint","yes")},4200);
   return ()=>{
     pendingTurns.current=[];clearTimeout(timer);clearTimeout(redraw.current);
     cancelLeaf();delete w.readingGesture;delete w.readerBack;delete w.readerTurn;display();
   };
 },[]);
 useEffect(()=>{
   if(!r)return;
   let active=true;
   async function update(){
     if(!active)return;
     getIframeDoc(book).forEach(doc=>{if(doc)bindPhoneTouch(doc)});
     const p=r.getPosition();
     if(p)locate({...p});
     const info=await r.getProgress();
     if(!active||!info?.totalPage||!p)return;
     setPages(info.currentPage+" / "+info.totalPage);
     const left=Math.max(0,info.totalPage-info.currentPage);
     const part=r.phoneNovel?.parts[Number(p.chapterDocIndex)];
     const chars=part?part.words/info.totalPage:420;
     if(part){
       const i=Number(p.chapterDocIndex);
       r.phoneNovel.preload(i+1);r.phoneNovel.preload(i-1);
       rememberChapter(p);
       timeLeft("全书约 "+formatTime(r.phoneNovel.total-part.start-part.words+chars*left));
     }
     estimate(fixed?"":"余 "+left+" 页"+(left?" · 约 "+Math.max(1,Math.ceil(left*chars/450))+" 分":""));
     const key=p.chapterHref||String(p.chapterDocIndex??0);
     if(lastChapter.current&&lastChapter.current!==key&&enabled("chapter"))showChapter(p.chapterTitle||book.name);
     lastChapter.current=key;
     const read=config.getObjectConfig(book.key,"phoneChapters",{});
     const value=Math.min(100,Math.round(info.currentPage/info.totalPage*100));
     if(value>(read[key]||0))config.setObjectConfig(book.key,{...read,[key]:value},"phoneChapters");
   }
   r.on("page-changed",update);r.on("rendered",update);
   const timer=setTimeout(update,150);
   return ()=>{active=false;clearTimeout(timer);r.off?.("page-changed",update);r.off?.("rendered",update)};
 },[r]);
 const jump=(v:number)=>{
   slide(null);navigate(()=>r.goToPercentage(v/100));setUndo(true);
   clearTimeout(undoTimer.current);undoTimer.current=window.setTimeout(()=>setUndo(false),8000);
 };
 const chapter=(dir:number)=>navigate(()=>chapters.length?(dir>0?r.nextChapter():r.prevChapter()):(dir>0?r.next():r.prev()));
 const setting=(label:string,on:boolean,fn:()=>void)=><button className="reader-row" role="switch" aria-checked={on} onClick={fn}>{label}<span className="reader-switch"/></button>;
 const row=(label:string,value:number,min:number,max:number,step:number,change:(n:number)=>void)=><div className="reader-row"><span>{label}</span>
   <button disabled={value<=min} aria-label={"减小"+label} onClick={()=>change(Math.max(min,+(value-step).toFixed(2)))}>−</button>
   <b>{value}</b><button aria-label={"增大"+label} disabled={value>=max} onClick={()=>change(Math.min(max,+(value+step).toFixed(2)))}>＋</button></div>;
 return <>
   {transition&&pane==="closed"&&<div className="chapter-card"><small>轻阅</small><strong>{transition}</strong></div>}
   <div className="reader-folio">{slots(0)}{activeMark&&<Icon name="bookmark" fill/>}</div>
   <div className="reader-folio bottom">{slots(3)}</div>
   {undo&&pane==="closed"&&<button className="reader-stop undo-place" onClick={()=>rewind()}>撤销进度跳转</button>}
   <BookSearch key={edition} r={r} pdf={book.format==="PDF"} shown={pane==="find"} closed={pane==="closed"} open={()=>setPane("find")} close={close}/>
   {auto&&pane==="closed"&&<button className="reader-stop" onClick={()=>setAuto(false)}>暂停{scroll?"滚屏":"翻页"}</button>}
   {hint && pane==="closed" && <div className="reader-hint">轻点中央打开菜单 · 左右滑动翻页</div>}
   {pane!=="closed"&&<>
    <div className={showPreview?"reader-scrim bounds-preview":"reader-scrim"} onClick={close}/>
    {pane==="bounds"&&<BoundsFrame values={[Math.max(limit,inset),Math.max(limit,right),top,bottom]} adjust={adjust}/>}
    <div className="reader-tools" style={showPreview?{display:"none"}:undefined}>
      <button aria-label="返回书架" onClick={leave}><Icon name="back"/></button>
      <strong>{book.name}</strong>
      <button aria-label="全书搜索" onClick={()=>{setAuto(false);setPane("find")}}><Icon name="search"/></button>
      <button aria-label={activeMark?"移除书签":"添加书签"} aria-pressed={!!activeMark} onClick={()=>mark(activeMark)}><Icon name="bookmark" fill={!!activeMark}/></button>
    </div>
    {pane!=="find"&&<section key={pane} className={pane==="bounds"?"reader-sheet reader-bounds":showPreview?"reader-sheet preview-sheet":"reader-sheet"} role="dialog" aria-label="阅读菜单">
      {pane==="main"?<>
        <div className="reader-label"><strong>{previewChapter?.label||title}</strong><span>{(seek??pct).toFixed(1)}%</span></div>
        <div className="reader-progress">
          <button aria-label={chapters.length?"上一章":"上一页"} onClick={()=>chapter(-1)}><Icon name="prev"/></button>
          <input aria-label="阅读进度" type="range" min="0" max="100" step="0.1" value={seek??pct}
             onChange={e=>slide(+e.target.value)} onPointerUp={e=>jump(+e.currentTarget.value)}
             onPointerCancel={()=>slide(null)} onKeyUp={e=>jump(+e.currentTarget.value)}/>
          <button aria-label={chapters.length?"下一章":"下一页"} onClick={()=>chapter(1)}><Icon name="next"/></button>
        </div>
        {part&&<div className="reader-count">本章 {part.words.toLocaleString()} 字 · 全书 {r.phoneNovel.total.toLocaleString()} 字 · {bookTime}</div>}
        <div className="reader-row"><button disabled={!history.length} onClick={()=>rewind()}>{undo?"撤销跳转":"↶ 跳转前"}</button><button onClick={()=>setPane("history")}>记录 · {history.length}</button><button onClick={()=>setPane("books")}>切换图书</button></div>
        <div className="reader-actions">
          {prefs.menu.filter(t=>!prefs.hidden.includes(t)).map(t=><button key={t} onClick={()=>{
            if(t==="目录"){setMarks(false);setPane("toc")}
            if(t==="排版")setPane("type");
            if(t==="亮度")setPane("sun");
            if(t==="日夜")toggleNight();
          }}><Icon name={t==="目录"?"toc":t==="排版"?"type":t==="亮度"||night?"sun":"moon"}/>{t==="日夜"?night?"日间":"夜间":t}</button>)}
          <button onClick={()=>setPane("options")}><Icon name="options"/>设置</button>
        </div>
      </>:<>
        <div className="reader-title"><button aria-label="返回菜单" onClick={()=>setPane(pane==="bounds"||pane==="detail"?"type":pane==="turn"?"options":"main")}><Icon name="back"/></button>
          <strong>{{detail:"正文与标题",turn:"翻页与快捷菜单",bounds:"正文显示范围",toc:"目录与书签",type:"阅读排版",sun:"亮度与主题",options:"阅读设置",novel:"TXT 文字处理",profiles:"排版方案",gesture:"手势与全屏",history:"跳转记录",page:"页面与翻页",books:"切换图书",fonts:"本地字体"}[pane]}</strong>
          <button aria-label="关闭菜单" onClick={close}><Icon name="close"/></button></div>
        {pane==="detail"&&<DisplayControls v={prefs} update={update} area="detail" wall={wall} fonts={fonts.map(f=>f[0])}/>}
        {pane==="turn"&&<>
          {effectControl}
          <button className="reader-advanced" disabled={effect==="none"} onClick={()=>previewTurn(effect,page.speed,prefs.shadow)}>
            {effect==="none"?"已关闭动画":"预览翻页 · 不改变进度"}
          </button>
          <Slider name="翻页速度" min={50} max={200} step={10} unit="%" value={page.speed} set={speed=>{
            const next={...page,speed};config.setObjectConfig("layout",next,"phonePage");changePage(next);
          }}/>
          <DisplayControls v={prefs} update={update} area="turn" wall={false} fonts={[]}/>
        </>}
        {pane==="bounds"&&<>
          {setting("左右独立调节",prefs.split,()=>update({split:!prefs.split,right:inset}))}
          {[prefs.split?"左边距":"左右边距","右边距","上边距","下边距"].map((name,i)=>i===1&&!prefs.split?null:
            <Slider key={i} name={name} value={[inset,right,top,bottom][i]} min={i<2?4:35} max={i<2?80:120} unit=" px" set={n=>adjust(i,n)}/>)}
          {page.width<100&&<button className="reader-advanced" onClick={()=>{
            const next={...page,width:100};config.setObjectConfig("layout",next,"phonePage");changePage(next);
          }}>正文宽度限制为 {page.width}%，点此解除</button>}
          <button className="reader-advanced" onClick={()=>{
            update({right:20,split:false});setInset(20);topMargin(41);bottomMargin(39);
            save("phoneInset",20);save("phoneTop",41);save("phoneBottom",39);refresh();
          }}>恢复默认边距</button>
        </>}
        {pane==="page"&&<PageOptions value={page} apply={changePage} edges={prefs.edges} changeEdges={edges=>update({edges})}/>}
        {pane==="books"&&<SwitchBook current={book.key} exit={record}/>}
        {pane==="fonts"&&<LocalFonts active={font} choose={chooseFont}/>}
        {pane==="history"&&<div className="reader-entries">{history.map((p,i)=><button key={i} onClick={()=>rewind(i)}><span>{p.chapterTitle||book.name} · {percent(p.percentage).toFixed(1)}%　{new Date(p.visitedAt).toLocaleTimeString()}</span></button>)}{!history.length&&<p>使用目录、搜索、书签或进度条跳转后可在这里返回。</p>}</div>}
        {pane==="profiles"&&<>
          <div className="reader-query"><input maxLength={25} placeholder="方案名称" value={name} onChange={e=>typeName(e.target.value)}/><button onClick={newProfile}>保存当前</button></div>
          <p>记录字体、字号、行距、间距、边距和配色。点方案名应用。</p>
          {layouts.map((p,i)=><div className="reader-row" key={p.name}><button onClick={()=>{applyProfile(p);reload()}}>{p.name}</button>
           <button aria-label="删除方案" onClick={()=>{storeProfiles(layouts.filter((_,j)=>j!==i));updatePrefs(n=>n+1)}}><Icon name="trash"/></button></div>)}
        </>}
        {pane==="gesture"&&<>
          {setting("沉浸式全屏",immersive,()=>{save("phoneImmersive",immersive?"no":"yes");fullscreen(!immersive)})}
          {Object.entries({dim:"左侧滑动调亮度",double:"双击切换日夜",hold:"长按两侧连续翻页",pull:"顶部下拉切换书签",chapter:"章节过渡页"}).map(([k,label])=><div key={k}>{setting(label,enabled(k),()=>flag(k))}</div>)}
          <p>点击下方区域轮换操作，自动启用九宫格。至少保留一个菜单入口。</p>
          <div className="reader-zones">{grid.map((value,i)=><button key={i} onClick={()=>zone(i)}>{gridOptions[value]}</button>)}</div>
          <button className="reader-advanced" onClick={()=>{save("phoneTap","normal");setTap("normal");setGrid(defaultGrid);config.setObjectConfig("zones",defaultGrid,"phoneGestures")}}>恢复默认点击区域</button>
        </>}
        {pane==="novel"&&<NovelSettings bookKey={book.key} r={r} apply={()=>{record();reindex(n=>n+1);refresh();layoutAnchor.current=null;close()}}/>}
        {pane==="toc"&&<>
          <div className="reader-choices">
            <button aria-pressed={!showMarks} onClick={()=>setMarks(false)}>目录 · {chapters.length}</button>
            <button aria-pressed={showMarks} onClick={()=>setMarks(true)}>书签 · {marks.length}</button>
          </div>
          {!showMarks?<ChapterBrowser parts={r?.phoneNovel?.parts} chapters={chapters} current={current} bookKey={book.key} label={chapterLabel} jump={goChapter}/>:<div className="reader-entries">
            {marks.length?marks.map(b=><div key={b.key} className="reader-mark">
              <button onClick={()=>{navigate(()=>r.goToPosition(b.cfi));close()}}><b>{b.chapter} · {percent(b.percentage).toFixed(1)}%</b><span>{b.label}</span></button>
              <button aria-label="删除书签" onClick={()=>mark(b)}><Icon name="trash"/></button>
            </div>):<p>点右上角的书签图标，记下当前页。</p>
            }
          </div>}
        </>}
        {pane==="type"&&(fixed?<p>本书为固定版式，字号、行距和页边距由原文件决定。</p>:<>
          <button className="reader-advanced" onClick={()=>setPane("bounds")}>正文显示范围 ›</button>
          <div className="reader-choices">{["紧凑","舒适","宽松"].map((t,i)=><button key={t} onClick={()=>{applyType(preset(i));update({split:false})}}>{t}</button>)}</div>
          <Slider name="字号" value={size} min={13} max={40} set={v=>applyType({...quick,size:v})}/>
          <Slider name="行距" value={line} min={1} max={3} step={.05} set={v=>applyType({...quick,line:v})}/>
          <Slider name="段间距" value={paragraph} min={0} max={36} set={v=>applyType({...quick,paragraph:v})}/>
          <Slider name="字间距" value={letter} min={0} max={6} step={.25} set={v=>applyType({...quick,letter:v})}/>
          <button className="reader-advanced" onClick={()=>setPane("detail")}>缩进、字重、标题与页眉页脚 ›</button>
          <div className="reader-choices">{fonts.map(([label,value])=><button key={value} style={{fontFamily:value}} aria-pressed={font===value} onClick={()=>chooseFont(value)}>{label}</button>)}</div>
          <button className="reader-advanced" onClick={()=>setPane("fonts")}>本地字体 · 导入与预览 ›</button>
          <button className="reader-advanced" onClick={()=>setPane("profiles")}>保存与切换排版方案 ›</button>
        </>)}
        {pane==="sun"&&<>
          <div className="reader-progress"><Icon name="sun"/><input type="range" min="4" max="100" aria-label="屏幕亮度" value={brightness<0?50:brightness} onChange={e=>{light(+e.target.value);save("phoneLight",e.target.value)}}/>
            <button aria-pressed={brightness<0} onClick={()=>{light(-1);save("phoneLight",-1)}}>{brightness<0?"跟随系统":brightness+"% · 恢复自动"}</button></div>
          <div className="reader-palettes">{themes.map(([label,bg,fg],i)=><button key={label} aria-pressed={theme===i} onClick={()=>color(i)}><span style={{background:bg,color:fg}}>阅</span>{label}</button>)}</div>
          <div className="reader-row">{["纸张","文字"].map((title,i)=><label key={title}>{title} <input type="color" value={custom[i]} onChange={e=>paint(custom.map((v,j)=>i===j?e.target.value:v))}/></label>)}
           <button onClick={customTheme}>应用配色</button></div>
          {setting("定时夜间模式",prefs.schedule,()=>update({schedule:!prefs.schedule}))}
          {prefs.schedule&&<div className="reader-row">{(["start","end"] as const).map(k=><label key={k}>{k==="start"?"入夜":"日间"} <input type="time" value={prefs[k]} onChange={e=>{if(e.target.value)update({[k]:e.target.value})}}/></label>)}</div>}
          {prefs.schedule&&prefs.start===prefs.end&&<p>请设置不同的开始和结束时间</p>}
          {!fixed&&setting("日夜独立排版",prefs.independentNight,()=>update({independentNight:!prefs.independentNight}))}
          {!fixed&&<DisplayControls v={prefs} update={update} area="paper" wall={wall} fonts={[]}/>}
          {!fixed&&<div className="reader-row"><label className="reader-upload">选择背景图片<input type="file" hidden accept="image/*" onChange={e=>{loadFile(e.target.files?.[0],"image");e.target.value=""}}/></label>
            {wall&&<button onClick={async()=>{await wallpaper();showWall(false)}}>移除图片</button>}</div>}
        </>}
        {pane==="options"&&<>
          <button className="reader-advanced" onClick={()=>setPane("page")}>页面、翻页速度与屏幕方向 ›</button>
          <button className="reader-advanced" onClick={()=>setPane("gesture")}>手势、九宫格与沉浸全屏 ›</button>
          {setting("本书独立阅读设置",independent(book.key),()=>{record();separate(book.key);location.reload()})}
          <div className="reader-choices">{[["single","左右翻页"],["scroll","上下滚动"]].map(([v,label])=><button key={v} aria-pressed={scroll===(v==="scroll")} onClick={()=>switchMode(v)}>{label}</button>)}</div>
          {!scroll&&effectControl}
          <button className="reader-advanced" onClick={()=>setPane("turn")}>翻页预览、灵敏度与快捷菜单 ›</button>
          {setting(scroll?"自动滚屏":"自动翻页",auto,()=>{setAuto(!auto);if(!auto)close()})}
          {scroll?row("滚屏速度",rate,10,110,10,v=>{speed(v);save("phoneRate",v)}):row("每页秒数",interval,3,120,1,v=>{seconds(v);save("phoneInterval",v)})}
          {row("两侧点击宽度 %",edge,15,40,5,v=>{setEdge(v);save("phoneEdge",v)})}
          <div className="reader-choices">{[["normal","左退右进"],["reverse","左进右退"],["both","两侧前进"],["grid","九宫格"]].map(([v,label])=><button key={v} aria-pressed={tap===v} onClick={()=>{setTap(v);save("phoneTap",v)}}>{label}</button>)}</div>
          {book.format==="TXT"&&<button className="reader-advanced" onClick={()=>setPane("novel")}>TXT 分章、编码与文字处理 ›</button>}

          {setting("阅读时屏幕常亮",awake,()=>{save("phoneAwake",awake?"no":"yes");wake(!awake)})}
          {setting("音量键翻页",volume,()=>{save("phoneVolume",volume?"no":"yes");keys(!volume)})}
          <p>中央区域打开菜单。开启音量键翻页后，音量减为下一页，音量加为上一页。</p>
          <button className="reader-advanced" onClick={()=>{record();sessionStorage.setItem("webReader","yes");location.reload()}}>使用原版阅读面板</button>
        </>}
      </>}
    </section>}
   </>}
 </>
}

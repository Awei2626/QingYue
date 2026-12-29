import {restoreFromBrowser} from "../../utils/file/restore";
import ReadingStats from "../reader/ReadingStats";
import {useState,useEffect,useMemo,useRef} from "react";
import Book from "../../models/Book";
import {useAppStore} from "../../store/useAppStore";
import BookUtil from "../../utils/file/bookUtil";
import DatabaseService from "../../utils/storage/databaseService";
import {ConfigService as config} from "../../qingyue";
import {getBookRecordLocation,isFavoriteKey,isTopKey} from "../../utils/reader/bookConfigCache";
import ReadingArt from "./ReadingArt";
import AboutDialog from "../../containers/settings/aboutSetting/AboutDialog";
import pkg from "../../../package.json";
import "./mobileShelf.css";

import {orders,fileSize,readGroups,setGroup,purge,coverImage} from "./shelfTools";
import {accents,applyAccent,palette} from "../appearance";
const systemDark=matchMedia("(prefers-color-scheme: dark)");
const modules=["继续阅读","分类筛选","搜索框"];
function useAppearance(){
  const [mode,setMode]=useState(()=>localStorage.getItem("uiMode")||
    (config.getReaderConfig("androidShelfNight")==="yes"?"深色":"跟随系统"));
  const [night,setNight]=useState(systemDark.matches);
  const [accent,setAccent]=useState(()=>palette(localStorage.getItem("uiAccent")).color);
  const [hidden,setHidden]=useState(()=>localStorage.getItem("uiHidden")?.split(",").filter(Boolean)||[]);
  const [haptic,setHaptic]=useState(()=>localStorage.getItem("uiHaptic")!=="off");
  useEffect(()=>{
    const update=()=>setNight(systemDark.matches);
    systemDark.addListener(update);
    return ()=>systemDark.removeListener(update);
  },[]);
  function paint(color:string){
    applyAccent(color);setAccent(color);localStorage.setItem("uiAccent",color);
  }
  function toggle(label:string){
    if(label==="操作振动"){
      localStorage.setItem("uiHaptic",haptic?"off":"on");setHaptic(!haptic);
    }else{
      const next=hidden.includes(label)?hidden.filter(t=>t!==label):[...hidden,label];
      setHidden(next);localStorage.setItem("uiHidden",next.join(","));
    }
  }
  const settings=<>
    <h2>外观与操作</h2>
    <div className="ms-options ms-prefs">
      <div className="ms-mode">{["跟随系统","浅色","深色"].map(t=>
        <button key={t} aria-pressed={mode===t} onClick={()=>{localStorage.setItem("uiMode",t);setMode(t)}}>{t}</button>)}</div>
      <div className="ms-label">主题色<small>{accent.toUpperCase()}</small></div>
      <div className="ms-swatches">{Object.entries(accents).map(([name,color])=>
        <button key={name} aria-label={name} aria-pressed={accent===color} onClick={()=>paint(color)}>
          <span style={{background:color}}>{accent===color&&<Icon id="check" size={18}/>}</span></button>)}
        <label><Icon id="plus" size={18}/><input type="color" aria-label="自定义主题色" value={accent} onChange={e=>paint(e.target.value)}/></label>
      </div>
      <button onClick={()=>toggle("操作振动")} aria-pressed={haptic}>操作振动<span className="ms-toggle"/></button>
    </div>
    <h2>首页显示</h2>
    <div className="ms-options">{modules.map(t=>
      <button key={t} onClick={()=>toggle(t)} aria-pressed={!hidden.includes(t)}>{t}<span className="ms-toggle"/></button>)}</div>
  </>;
  return {dark:mode==="深色"||mode==="跟随系统"&&night,settings,hidden};
}
const paths={
  stats:"M4 20V10h3v10zM11 20V4h3v16zM18 20v-7h3v7z",
  user:"M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 7 0 0 1 16 0Z",
  folder:"M2 6V4h8l2 3h10v13H2Z",
  bin:"M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
  sort:"M3 6h12M3 12h9M3 18h6M18 5v14m-3-3 3 3 3-3",
  check:"M4 12l5 5L20 6",
  pin:"M8 3h8l-1 8 4 4H5l4-4zM12 15v6",
  book:"M12 6Q7 3 2 5v14q5-2 10 1q5-3 10-1V5q-5-2-10 1v14",
  shelf:"M3 4h4v16H3zM8 4h4v16H8zM14 5l4-1 4 15-4 1z",
  heart:"M12 21S2 15 2 8.5C2 3 9 1 12 6c3-5 10-3 10 2.5C22 15 12 21 12 21Z",
  plus:"M12 4v16M4 12h16", search:"M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6",
  grid:"M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  list:"M3 5h3M10 5h11M3 12h3M10 12h11M3 19h3M10 19h11",
  right:"m9 5 7 7-7 7",close:"M5 5l14 14M19 5 5 19",moon:"M20 14A9 9 0 0 1 10 3 9 9 0 1 0 20 14Z",
  more:"M4 12h1m6.5 0h1m6.5 0h1",back:"m14 5-7 7 7 7"
};
function Icon({id,size=22}:{id:keyof typeof paths,size?:number}){
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={id==="more"?3.5:1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[id]}/></svg>
}
function toggleClassic(enabled:boolean){
  sessionStorage.setItem("classicShelf",enabled?"yes":"no");
  history.replaceState(null,"","#/manager/home");
  location.reload();
}
function importBooks(){document.querySelector<HTMLInputElement>(".import-from-local input[type=file]")?.click()}
const progress=(book:Book)=>Math.min(100,Math.max(0,Math.round((Number(getBookRecordLocation(book.key)?.percentage)||0)*100)));
const colors=["#235e57","#af6447","#425d78","#85734e","#75526a","#497471"];
function Cover({book}:{book:Book}){
  const [failed,fail]=useState(false);
  const seed=Array.from(book.name).reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,0);
  const shade=seed%colors.length;
  const design=Math.floor(seed/7)%4;
  return <span className="ms-cover" style={{backgroundColor:colors[shade]}}>
    {book.cover&&!failed?<img loading="lazy" src={book.cover} alt="" onError={()=>fail(true)}/>:<>
      <strong>{book.name}</strong>
      <svg viewBox="0 0 100 85" aria-hidden="true">{design===0?<g fill="none" stroke="#ffeacd" strokeWidth="1.5">
          {[0,1,2,3,4,5,6,7].map(n=><ellipse key={n} cx="50" cy="52" rx={19+n*3} ry="38" transform={`rotate(${n*19} 50 52)`} opacity=".68"/>)}
          <circle cx="50" cy="52" r="9" fill="#ffe1ae"/>
        </g>:design===1?<g>
          <circle cx="36" cy="39" r="25" fill="#f0bf86"/>
          <path d="M0 49H100V85H0Z" fill="#153d48" opacity=".75"/>
          {[0,1,2,3,4].map(n=><path key={n} d={`M0 ${50+n*8}q20 -7 40 0t40 0t40 0`} fill="none" stroke="#fcf1ce" opacity=".65"/>)}
        </g>:design===2?<g fill="#fff1cb">
          <path d="M48 85V46a26 26 0 0 1 52 0v39Z" opacity=".55"/>
          <path d="M1 85V55a29 29 0 0 1 58 0v30Z" fill="#102c32" opacity=".53"/>
          <circle cx="63" cy="32" r="12"/>
          <path d="M37 85V74H49V63H61V52H73V41H85V30H100V85Z" opacity=".65"/>
        </g>:<><circle cx="65" cy="28" r="16" fill="#ffe1ae"/>
        <path d="M0 54L33 19 77 57 100 35V85H0Z" fill="#fff" opacity=".3"/>
        <path d="M0 32L51 68 83 43 100 51V85H0Z" fill="#132e35" opacity=".5"/>
        <path d="M0 62Q15 47 46 65T100 61V85H0Z" fill="#f5eacf" opacity=".6"/></>}
      </svg></>}
  </span>
}

export default function MobileShelf({classic}:{classic:boolean}){
  const keys=useAppStore(s=>s.manager.books);
  const setBook=useAppStore(s=>s.handleReadingBook);
  const [rows,setBooks]=useState<Book[]>([]);
  const [loaded,ready]=useState(false);
  const [tab,select]=useState(0);
  const [query,search]=useState("");
  const {dark,settings,hidden}=useAppearance();
  const [searching,setSearching]=useState(false);
  const [list,changeList]=useState(config.getReaderConfig("androidShelfRows")==="yes");
  const [filter,choose]=useState(0);
  const [rev,refresh]=useState(0);
  const [error,setError]=useState(false);
  useEffect(()=>{
    document.documentElement.dataset.shelfTheme=dark?"dark":"light";
    const title=document.title;
    if(dark&&!classic)document.title="轻阅 · 夜间书架";
    return ()=>{delete document.documentElement.dataset.shelfTheme;document.title=title};
  },[dark,classic]);

  const fetchBooks=useAppStore(s=>s.handleFetchBooks);
  const [panel,show]=useState("");
  const [about,setAbout]=useState(false);
  const [group,filterGroup]=useState<string|null>(null);
  const [order,sort]=useState(Number(config.getReaderConfig("phoneOrder"))||0);
  const [reverse,flip]=useState(config.getReaderConfig("phoneReverse")==="yes");
  const [multi,manage]=useState(false);
  const [ids,mark]=useState<string[]>([]);
  const [draft,edit]=useState<Book|null>(null);
  const [oldName,rename]=useState("");
  const [name,type]=useState("");
  const [busy,lock]=useState(false);
  const [notice,tell]=useState("");
  const hold=useRef<number|undefined>(undefined);
  const held=useRef(false);
  const trash=tab===3;
  const groups=useMemo(readGroups,[rev,keys]);
  const deleted=useMemo(()=>new Set<string>(config.getAllListConfig("deletedBooks")||[]),[rev,keys]);
  const books=useMemo(()=>rows.filter(b=>deleted.has(b.key)===trash),[rows,deleted,trash]);
  useEffect(()=>{
    if(classic)return;
    let active=true;
    const timer=setTimeout(()=>DatabaseService.getAllRecords("books").then(result=>{
      if(!active)return;
      setBooks((result as Book[]).slice().reverse());
      ready(true);
    }).catch(()=>{if(active)setError(true)}),80);
    return ()=>{active=false;clearTimeout(timer)};
  },[keys,classic,rev]);
  useEffect(()=>{
    const timer=setTimeout(()=>tell(""),2300);
    return ()=>clearTimeout(timer);
  },[notice]);
  useEffect(()=>()=>clearTimeout(hold.current),[]);
  function clear(){manage(false);mark([]);show("");edit(null)}
  function go(i:number){select(i);setSearching(false);search("");choose(0);filterGroup(null);clear()}
  function close(){
    if(busy)return;
    if(panel==="incoming")location.assign("qingyue://cancel-import");
    if(["name","removeGroup"].includes(panel))show("groups");
    else {show("");if(!multi)mark([])}
  }
  useEffect(()=>{
    (window as any).offerShelfBook=()=>{
      if(!loaded&&!classic||busy||!document.querySelector(".import-from-local input[type=file]"))return false;
      if(classic){toggleClassic(false);return false}
      go(0);show("incoming");return true;
    };
    (window as any).shelfBack=()=>{
      const back=document.querySelector<HTMLButtonElement>("dialog.qy-about[open] [data-qy-back]");
      if(back){back.click();return true}
      if(classic){toggleClassic(false);return true}
      if(panel)close();
      else if(multi)clear();
      else if(query)search("");
      else if(searching)setSearching(false);
      else if(group!==null)filterGroup(null);
      else if(tab||filter)go(0);
      else return false;
      return true;
    };
    return ()=>{delete (window as any).shelfBack;delete (window as any).offerShelfBook};
  });
  const visible=useMemo(()=>{
    const assigned=group===null?null:new Set(group===""?Array.from(groups.values()).flat():groups.get(group));
    const recent:string[]=config.getAllListConfig("recentBooks")||[];
    const rank=new Map(recent.map((key,i)=>[key,i]));
    const collator=new Intl.Collator("zh-CN",{numeric:true});
    const compare=(a:Book,b:Book)=>{
      switch(order){
        case 1:return (rank.get(a.key)??recent.length)-(rank.get(b.key)??recent.length);
        case 2:return collator.compare(a.name,b.name);
        case 3:return collator.compare(a.author,b.author);
        case 4:return b.size-a.size;
        case 5:return progress(b)-progress(a);
        default:return b.key.localeCompare(a.key);
      }
    };
    return books.filter(b=>{
      const p=progress(b);
      return (tab!==1||isFavoriteKey(b.key))&&(!filter||[0,p>0&&p<100,p===0,p===100][filter])
        &&(!assigned||assigned.has(b.key)===(group!==""))
        &&(b.name+" "+b.author).toLowerCase().includes(query.trim().toLowerCase())
    }).sort((a,b)=>(!trash&&Number(isTopKey(b.key))-Number(isTopKey(a.key)))||compare(a,b)*(reverse?-1:1));
  },[books,tab,filter,query,group,groups,order,reverse,trash]);
  const chosen=useMemo(()=>new Set(ids),[ids]);
  const selected=books.filter(b=>chosen.has(b.key));
  const book=selected[0];
  const favorite=ids.every(isFavoriteKey),pinned=ids.every(isTopKey);
  function toggle(key:string){mark(chosen.has(key)?ids.filter(k=>k!==key):[...ids,key])}
  function menu(b:Book){mark([b.key]);show("menu")}
  function finish(message:string){clear();refresh(r=>r+1);tell(message)}
  function changeFlag(list:string,remove:boolean,message:string){
    for(const key of ids){
      if(remove)config.deleteListConfig(key,list);
      else if(!(list==="favoriteBooks"&&isFavoriteKey(key))&&!(list==="topBooks"&&isTopKey(key)))config.setListConfig(key,list);
    }
    finish(message);fetchBooks();
  }
  function startName(old=""){rename(old);type(old);show("name")}
  function saveName(){
    const value=name.trim();
    if(!value||["全部分组","未分组"].includes(value)||value in Object.prototype||groups.has(value))return tell("请输入有效且不重复的分组名");
    setGroup(value,oldName?groups.get(oldName)||[]:ids);
    if(oldName)config.deleteMapConfig(oldName,"shelfList");
    if(oldName&&group===oldName)filterGroup(value);
    if(ids.length&&!oldName)return finish("已加入 "+value);
    refresh(r=>r+1);show("groups");
  }
  async function save(){
    if(busy)return;
    lock(true);
    try{
      if(panel==="edit"&&draft){
        if(!draft.name.trim())return tell("书名不能为空");
        await DatabaseService.updateRecord({...draft,name:draft.name.trim(),author:draft.author.trim()},"books");
      }else if(panel==="purge"&&trash){
        for(const b of selected)await purge(b);
      }else return;
      finish(panel==="edit"?"已保存图书信息":"已永久删除 "+ids.length+" 本");fetchBooks();
    }catch{finish("操作未完成，请检查书库和存储空间");fetchBooks()}
    finally{lock(false)}
  }
  async function chooseCover(file?:File){
    if(!file||!draft)return;
    lock(true);
    try{edit({...draft,cover:await coverImage(file)})}
    catch{tell("图片无法打开，请换一张")}
    finally{lock(false)}
  }
  if(classic)return <button className="ms-return" onClick={()=>toggleClassic(false)}>‹ 返回手机书架</button>;
  const recent:string[]=config.getAllListConfig("recentBooks")||[];
  const byKey=new Map(books.map(b=>[b.key,b]));
  const last=recent.map(key=>byKey.get(key)).find(b=>b && getBookRecordLocation(b.key) && progress(b)<100);
  const open=(b:Book)=>{clear();setBook(b);BookUtil.redirectBook(b)};
  const switchList=()=>{config.setReaderConfig("androidShelfRows",list?"no":"yes");changeList(!list)};
  const library=tab!==2&&tab!==4;
  const compact=!tab&&hidden.includes("搜索框");
  async function restoreLocal(){
    if(busy)return;
    lock(true);
    try{
      const result=await restoreFromBrowser();
      if(result==="success"){
        await fetchBooks();
        finish("本地备份已恢复");
      }else if(result!=="cancel")tell("恢复失败，请检查备份文件");
    }catch{tell("恢复失败，请检查备份文件")}
    finally{lock(false)}
  }
  return <section className={"ms"+(dark?" ms-dark":"")}>
    {multi?<header className="ms-bulk"><button onClick={clear}>取消</button><strong>已选 {ids.length} 本</strong>
      <button onClick={()=>mark(visible.filter(b=>!chosen.has(b.key)).map(b=>b.key))}>反选</button>
      <button onClick={()=>mark(visible.map(b=>b.key))}>全选</button></header>:<>
    <header><div className="ms-brand"><span><svg width="34" height="34" viewBox="0 0 96 96" aria-hidden="true">
      <circle cx="48" cy="27" r="11" fill="#f9ce7e"/><path fill="#fff" d="M13 31Q32 31 46 43V77Q32 66 13 66ZM50 43Q64 31 83 31V66Q64 66 50 77Z"/></svg></span>{["轻阅","我的收藏","我的","回收站","阅读统计"][tab]}</div>
      {tab===2&&<small>轻阅 {pkg.version}</small>}
      {compact&&!!books.length&&<button aria-label="搜索" onClick={()=>{setSearching(!searching);search("")}}><Icon id="search"/></button>}
      {library&&!trash&&<button aria-label="导入图书" className="ms-add" onClick={importBooks}><Icon id="plus" size={24}/></button>}
    </header>
    </>}
    <main key={tab}>
      {tab===4?<div className="ms-options ms-stats"><ReadingStats books={books}/></div>:tab===2?<div className="ms-settings">
        {settings}
        <h2>书库管理</h2><div className="ms-options">
        <button onClick={importBooks}><Icon id="plus"/>导入图书<Icon id="right" size={17}/></button>
        <button onClick={()=>show("groups")}><Icon id="folder"/>分组管理<Icon id="right" size={17}/></button>
        <button onClick={()=>go(3)}><Icon id="bin"/>回收站 · {rows.filter(b=>deleted.has(b.key)).length} 本<Icon id="right" size={17}/></button>
        <button onClick={()=>location.assign("qingyue://backup")}><Icon id="folder"/>本地备份<Icon id="right" size={17}/></button>
        <button disabled={busy} onClick={restoreLocal}><Icon id="folder"/>本地恢复<Icon id="right" size={17}/></button>
        <button onClick={()=>toggleClassic(true)}><Icon id="grid"/>完整管理界面<Icon id="right" size={17}/></button></div>
        <p>长按封面可整理图书。完整管理界面可查看笔记和调整阅读设置。</p>
        <p>图书保存在应用内。卸载或清除数据前，请先备份。</p>
        <div className="ms-options"><button onClick={()=>setAbout(true)}><Icon id="book"/>关于轻阅与开源许可<Icon id="right" size={17}/></button></div>
        {about&&<AboutDialog close={()=>setAbout(false)}/>}
      </div>:error?<div className="ms-empty" role="alert"><Icon id="book" size={42}/><h2>暂时无法读取书库</h2><p>请检查设备剩余空间后重试</p><button onClick={()=>location.reload()}>重新加载</button></div>
      :!loaded?<div className="ms-empty" role="status"><Icon id="shelf" size={38}/>正在整理书架…</div>
      :!books.length&&!tab?<div className="ms-empty"><ReadingArt/>
        <h2>从第一本书开始</h2><p>导入手机里的 EPUB、TXT 或 PDF</p>
        <button className="ms-primary" onClick={importBooks}><Icon id="plus" size={20}/>导入图书</button>
        <button disabled={busy} onClick={restoreLocal}><Icon id="folder" size={18}/>从本地备份恢复</button>
        <small>图书保存在本机，请定期备份</small>
      </div>:<>
        {!multi&&<>{(!compact||searching)&&<label className="ms-search"><Icon id="search" size={20}/><input autoFocus={compact} aria-label="搜索书名或作者" placeholder="搜索书名或作者" value={query} onChange={e=>search(e.target.value)}/>{query&&<button onClick={()=>search("")} aria-label="清除"><Icon id="close" size={18}/></button>}</label>}
        {!tab&&!hidden.includes("继续阅读")&&group===null&&!filter&&!query&&last&&progress(last)<100&&<button className="ms-resume" onClick={()=>open(last)}><Cover book={last}/><span><small>继续阅读</small><strong>{last.name}</strong>
          <span className="ms-track"><i style={{width:progress(last)+"%"}}/></span><small>已读 {progress(last)}%</small></span><Icon id="right" size={18}/></button>}
        <div className="ms-heading"><h1>{trash?"已删除":tab?"收藏图书":"我的书架"}</h1><small>{visible.length} 本</small>
          <button onClick={switchList} aria-label={list?"切换网格":"切换列表"}><Icon id={list?"grid":"list"}/></button>
        </div>
        <div className="ms-tools">
          {!trash&&<button onClick={()=>show("groups")}><Icon id="folder" size={18}/><span>{group??"全部分组"}</span>{group===""&&"未分组"}</button>}
          <button onClick={()=>show("sort")}><Icon id="sort" size={18}/>{orders[order]}{reverse?" ↑":""}</button>
          <button disabled={!visible.length} onClick={()=>manage(true)}>多选</button>
        </div>
        {!trash&&(!!tab||!hidden.includes("分类筛选"))&&<div className="ms-filters">{["全部","阅读中","未读","已读完"].map((t,i)=><button key={t} aria-pressed={filter===i} onClick={()=>choose(i)}>{t}</button>)}</div>}
        </>}
        {!visible.length&&<div className="ms-blank"><Icon id={trash?"bin":query?"search":"book"} size={36}/>
          <h2>{query?"没有找到相关图书":trash?"回收站为空":filter||group!==null?"这个分类还没有书":"还没有收藏"}</h2>
          {(query||filter>0||group!==null)?<button onClick={()=>go(tab)}>清除筛选</button>:!trash&&<p>长按封面即可加入收藏</p>}</div>}
        <div className={list?"ms-list":"ms-grid"}>{visible.map(b=><article key={b.key}>
          <button className="ms-open" aria-pressed={multi?chosen.has(b.key):undefined}
            onPointerDown={()=>{held.current=false;clearTimeout(hold.current);if(!multi)hold.current=window.setTimeout(()=>{held.current=true;menu(b)},480)}}
            onPointerCancel={()=>clearTimeout(hold.current)} onPointerUp={()=>clearTimeout(hold.current)}
            onPointerLeave={()=>clearTimeout(hold.current)} onContextMenu={e=>e.preventDefault()}
            onClick={()=>{if(held.current){held.current=false;return}multi?toggle(b.key):trash?menu(b):open(b)}}>
            <Cover book={b}/><span className="ms-caption"><strong>{b.name}</strong>
            <small>{list&&b.author?b.author+" · ":""}{progress(b)?progress(b)+"%":b.format.toUpperCase()}</small></span>
            {multi?<span className="ms-badge">{chosen.has(b.key)&&<Icon id="check" size={16}/>}</span>:!trash&&isTopKey(b.key)&&<span className="ms-badge" aria-label="置顶"><Icon id="pin" size={14}/></span>}
          </button>
          {!multi&&<button className="ms-more" onClick={()=>menu(b)} aria-label={b.name+"的操作"}><Icon id="more" size={19}/></button>}
        </article>)}</div>
      </>}
    </main>
    {multi?<nav className="ms-actions">
      {trash?<><button disabled={!ids.length} onClick={()=>changeFlag("deletedBooks",true,"已恢复 "+ids.length+" 本")}>恢复</button>
        <button disabled={!ids.length} className="ms-danger" onClick={()=>show("purge")}>永久删除</button></>:<>
        <button disabled={!ids.length} onClick={()=>show("groups")}>分组</button>
        <button disabled={!ids.length} onClick={()=>changeFlag("favoriteBooks",favorite,"收藏已更新")}>{ids.length&&favorite?"取消收藏":"收藏"}</button>
        <button disabled={!ids.length} onClick={()=>changeFlag("topBooks",pinned,"置顶已更新")}>{ids.length&&pinned?"取消置顶":"置顶"}</button>
        <button disabled={!ids.length} className="ms-danger" onClick={()=>show("trash")}>删除</button></>}
    </nav>:<nav>{(["shelf","heart","stats","user"] as const).map((id,i)=>{
      const target=[0,1,4,2][i];
      return <button key={id} aria-pressed={tab===target||trash&&target===2} onClick={()=>go(target)}><Icon id={id}/>{["书架","收藏","统计","我的"][i]}</button>
    })}</nav>}
    {panel&&<div className="ms-shade" onClick={close}><div className="ms-options ms-sheet" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}>
      <button className="ms-x" aria-label="关闭" onClick={close}><Icon id="close"/></button>
      {panel==="menu"&&book&&<>
        <h2>{book.name}</h2><p>{book.author||"未知作者"} · {book.format.toUpperCase()} · {fileSize(book.size)} · 已读 {progress(book)}%</p>
        {trash?<><button onClick={()=>changeFlag("deletedBooks",true,"已恢复到书架")}>恢复到书架</button>
          <button className="ms-danger" onClick={()=>show("purge")}>永久删除</button></>:<div className="ms-menus">
          <button onClick={()=>open(book)}>打开图书</button>
          <button onClick={()=>{manage(true);show("")}}>多选</button>
          <button onClick={()=>changeFlag("favoriteBooks",favorite,"收藏已更新")}>{favorite?"取消收藏":"加入收藏"}</button>
          <button onClick={()=>changeFlag("topBooks",pinned,"置顶已更新")}>{pinned?"取消置顶":"置顶"}</button>
          <button onClick={()=>show("groups")}>整理分组</button>
          <button onClick={()=>{edit(book);show("edit")}}>编辑信息与封面</button>
          {["export","share"].map((action,i)=><button key={action} onClick={()=>{
            sessionStorage.setItem("shelfTransfer",book.key);
            location.assign("qingyue://"+action);clear();
          }}>{i?"分享原文件":"导出原文件"}</button>)}
          <button onClick={()=>show("details")}>图书详情</button>
          <button className="ms-danger" onClick={()=>show("trash")}>移入回收站</button>
        </div>}
      </>}
      {panel==="details"&&book&&<>
        <h2>{book.name}</h2><p>{book.author||"未知作者"} · {book.format.toUpperCase()} · {fileSize(book.size)}</p>
        <p>分组　{Array.from(groups).filter(([,keys])=>keys.includes(book.key)).map(([n])=>n).join("、")||"未分组"}</p>
        <p>阅读进度　{progress(book)}%</p>
        {/^\d{13}/.test(book.key)&&<p>导入时间　{new Date(Number(book.key.slice(0,13))).toLocaleDateString()}</p>}
        {book.publisher&&<p>出版社　{book.publisher}</p>}{book.isbn&&<p>ISBN　{book.isbn}</p>}
        {book.description&&<p>{book.description.replace(/<[^>]+>/g,"")}</p>}
      </>}
      {panel==="edit"&&draft&&<>
        <h2>编辑图书</h2>
        <div className="ms-picture"><Cover book={draft}/><label>更换封面<input hidden type="file" accept="image/*" disabled={busy} onChange={e=>{chooseCover(e.target.files?.[0]);e.target.value=""}}/></label>
        {draft.cover&&<button onClick={()=>edit({...draft,cover:""})}>默认封面</button>}</div>
        <label>书名<input maxLength={200} value={draft.name} onChange={e=>edit({...draft,name:e.target.value})}/></label>
        <label>作者<input maxLength={120} value={draft.author||""} onChange={e=>edit({...draft,author:e.target.value})}/></label>
        <button className="ms-confirm" disabled={busy} onClick={save}>{busy?"处理中…":"保存"}</button>
      </>}
      {panel==="incoming"&&<>
        <h2>导入图书</h2><p>将此文件复制到轻阅书架？</p>
        <button className="ms-confirm" onClick={()=>{importBooks();clear()}}>导入</button>
        <button onClick={close}>取消</button>
      </>}
      {panel==="sort"&&<>
        <h2>排序方式</h2>
        {orders.map((label,i)=><button key={label} onClick={()=>{sort(i);config.setReaderConfig("phoneOrder",String(i));close()}}>{label}{order===i&&<Icon id="check"/>}</button>)}
        <button onClick={()=>{flip(!reverse);config.setReaderConfig("phoneReverse",reverse?"no":"yes")}}>反向排序{reverse&&<Icon id="check"/>}</button>
      </>}
      {panel==="groups"&&<>
        <h2>{ids.length?"整理 "+ids.length+" 本书":"书架分组"}</h2>
        <button onClick={()=>startName()}><Icon id="plus"/>新建分组</button>
        {!ids.length&&<><button onClick={()=>{go(tab===1?1:0)}}>全部分组</button>
          <button onClick={()=>{go(tab===1?1:0);filterGroup("")}}>未分组</button></>}
        {Array.from(groups).map(([label,items])=>{
          const members=new Set(items);
          const included=ids.every(k=>members.has(k));
          return <div className="ms-group" key={label}>
            <button onClick={()=>{
              if(!ids.length){go(tab===1?1:0);filterGroup(label);return}
              setGroup(label,included?items.filter(k=>!chosen.has(k)):Array.from(new Set([...items,...ids])));
              finish((included?"已移出 ":"已加入 ")+label);
            }}><span>{label}</span><small>{ids.length?included?"移出":"加入":rows.filter(b=>!deleted.has(b.key)&&members.has(b.key)).length+" 本"}</small></button>
            {!ids.length&&<><button onClick={()=>startName(label)}>改名</button><button className="ms-danger" onClick={()=>{rename(label);show("removeGroup")}}>删除</button></>}
          </div>
        })}
      </>}
      {panel==="name"&&<>
        <h2>{oldName?"修改分组名":"新建分组"}</h2>
        <input autoFocus placeholder="输入分组名称" maxLength={40} value={name} onChange={e=>type(e.target.value)}/>
        <button className="ms-confirm" onClick={saveName}>{ids.length?"创建并加入":"保存"}</button>
      </>}
      {panel==="removeGroup"&&<>
        <h2>删除“{oldName}”？</h2><p>只删除分组，书籍和阅读记录都会保留。</p>
        <button className="ms-danger" onClick={()=>{config.deleteMapConfig(oldName,"shelfList");if(group===oldName)filterGroup(null);refresh(r=>r+1);show("groups")}}>确认删除分组</button>
      </>}
      {(panel==="trash"||panel==="purge")&&<>
        <h2>{panel==="trash"?"移入回收站":"永久删除"} {ids.length} 本书？</h2>
        <p>{selected.slice(0,3).map(b=>"《"+b.name+"》").join("、")}{ids.length>3?"…":""}</p>
        <p>{panel==="trash"?"可在「我的 → 回收站」恢复图书和阅读进度。":"本机书籍、笔记、书签和进度将永久删除，无法撤销。手机原文件不受影响。"}</p>
        <button disabled={busy} className="ms-danger" onClick={()=>panel==="trash"?changeFlag("deletedBooks",false,"已移入回收站"):save()}>{busy?"正在删除…":panel==="trash"?"确认移入回收站":"确认永久删除"}</button>
        <button disabled={busy} onClick={close}>取消</button>
      </>}
    </div></div>}
    {notice&&<div className="ms-notice" role="status">{notice}</div>}
  </section>
}

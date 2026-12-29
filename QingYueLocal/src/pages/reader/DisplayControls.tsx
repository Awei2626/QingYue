import type {DisplayPrefs} from "./displayRules";

export function Slider({name,value,min,max,step=1,unit="",set}:{name:string;value:number;min:number;max:number;step?:number;unit?:string;set:(n:number)=>void}){
 return <label className="reader-progress adjust"><span>{name}</span>
   <input type="range" aria-label={name} min={min} max={max} step={step} value={Math.max(min,value)} aria-valuetext={value<min?"原书":value+unit} onChange={e=>set(+e.target.value)}/>
   <small>{value<min?"原书":value+unit}</small>
 </label>
}
type Props={v:DisplayPrefs;update:(delta:Partial<DisplayPrefs>)=>void};
export function DisplayControls({v,update,area,wall,fonts}:{area:string;wall:boolean;fonts:string[]}&Props){
 const slider=(key:keyof DisplayPrefs,name:string,min:number,max:number,step=1,unit="")=>
   <Slider {...{name,min,max,step,unit}} value={Number(v[key])} set={n=>update({[key]:n})}/>;
 const choices=(key:keyof DisplayPrefs,items:string[])=><div className="reader-choices">{items.map((t,i)=>
   <button key={t} aria-pressed={v[key]===i} onClick={()=>update({[key]:i})}>{t}</button>)}</div>;
 if(area==="paper")return <>
   <p>纸张纹理</p>{choices("texture",["纯色","纸纹","羊皮","细纹"])}
   {wall&&<>{slider("blur","背景虚化",0,24)}{slider("zoom","图片缩放",100,250,5,"%")}
     {slider("x","横向裁剪",0,100,1,"%")}{slider("y","纵向裁剪",0,100,1,"%")}</>}
 </>;
 if(area==="detail")return <>
   {slider("indent","首行缩进",0,4,.5," 字")}
   {slider("weight","字重",100,900,100)}
   {slider("ink","文字不透明度",20,100,1,"%")}
   <button className="reader-advanced" onClick={()=>update({indent:-1,weight:0,ink:100})}>恢复原书字重和缩进</button>
   <p>章节标题</p>{slider("titleSize","标题字号",14,48)}
   {choices("titleFont",fonts)}{choices("titleAlign",["原书","居左","居中","居右"])}
   <button className="reader-advanced" onClick={()=>update({titleSize:0,titleAlign:0,titleFont:0})}>恢复原书标题</button>
   <p>页眉和页脚</p>
   {slider("folioSize","字号",10,18)}{slider("folioAlpha","不透明度",0,100,1,"%")}
   <div className="reader-row"><label>颜色 <input type="color" value={v.folioColor||"#808080"} onChange={e=>update({folioColor:e.target.value})}/></label>
     <button className="reader-advanced" style={{width:"auto",paddingInline:12}} onClick={()=>update({folioColor:""})}>跟随正文</button></div>
 </>;
 return <>
   {slider("distance","翻页距离",5,45,1,"%")}{slider("shadow","阴影强度",0,150,5,"%")}
   <p>快捷菜单 · 设置始终保留</p>
   {v.menu.map((name,i)=><div className="reader-row menu-edit" key={name}><span>{name}</span>
     <button disabled={!i} aria-label={"上移"+name} onClick={()=>{
       const menu=[...v.menu];[menu[i],menu[i-1]]=[menu[i-1],menu[i]];update({menu});
     }}>↑</button>
     <button aria-pressed={!v.hidden.includes(name)} onClick={()=>update({hidden:v.hidden.includes(name)?v.hidden.filter(t=>t!==name):[...v.hidden,name]})}>{v.hidden.includes(name)?"已隐藏":"已显示"}</button>
   </div>)}
 </>
}
export function BoundsFrame({values,adjust}:{values:number[];adjust:(i:number,n:number)=>void}){
 return <div className="bounds-frame" style={{left:values[0],right:values[1],top:values[2],bottom:values[3]}}>
  {["左","右","上","下"].map((t,i)=><div key={t} className={"grip g"+i} aria-hidden="true"
   onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);e.preventDefault()}}
   onPointerMove={e=>{
     if(!e.currentTarget.hasPointerCapture(e.pointerId))return;
     const box=e.currentTarget.closest(".phone-reading")!.getBoundingClientRect();
     const n=[e.clientX-box.left,box.right-e.clientX,e.clientY-box.top,box.bottom-e.clientY][i];
     adjust(i,Math.round(Math.max(i<2?4:35,Math.min(i<2?80:120,n))));
   }}/>)}
 </div>
}

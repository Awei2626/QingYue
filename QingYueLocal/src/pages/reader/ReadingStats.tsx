import {ReadingTimeUtil,ConfigService} from "../../qingyue";
import Book from "../../models/Book";
const util=new ReadingTimeUtil(ConfigService,{registerUnloadHandler:()=>()=>{}});
export function duration(seconds:number){
 const m=Math.floor(seconds/60);
 return m>=60?Math.floor(m/60)+" 小时 "+m%60+" 分":m?m+" 分 "+Math.floor(seconds%60)+" 秒":Math.floor(seconds||0)+" 秒";
}
export default function ReadingStats({books}:{books:Book[]}){
 const totals=util.getBookTotals() as Record<string,number>;
 const daily=util.getDailyTotals() as Record<string,number>;
 const total=Object.values(daily).reduce((a,b)=>a+b,0);
 const today=daily[ReadingTimeUtil.dateToKey(new Date())]||0;
 const ordered=books.filter(b=>totals[b.key]).sort((a,b)=>totals[b.key]-totals[a.key]);
 return <>
   <h2>阅读时长</h2>
   <p>今日　{duration(today)}<br/>累计　{duration(total)}</p>
   {ordered.map(b=><div className="ms-group" key={b.key} style={{paddingBlock:12}}><span>{b.name}</span><small>{duration(totals[b.key])}</small></div>)}
   {!ordered.length&&<p>阅读结束返回书架后，可在此查看各书时长。</p>}
 </>
}

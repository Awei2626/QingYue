import { createServer } from "vite";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const web = fileURLToPath(new URL(".",import.meta.url));
process.chdir(web);
const sdk = process.env.ANDROID_HOME || readFileSync("../local.properties","utf8")
  .match(/^sdk\.dir\s*=\s*(.+)$/m)[1].trim().replace(/\\([:\\])/g,"$1");
const adb = path.join(sdk,"platform-tools",process.platform==="win32"?"adb.exe":"adb");
const run = (...args)=>execFileSync(adb,args,{encoding:"utf8",windowsHide:true}).trim();
const devices = run("devices").split(/\r?\n/).filter(x=>/\sdevice$/.test(x)).map(x=>x.split(/\s/)[0]);
const id = process.argv.slice(2).find(a=>!a.startsWith("--")) || (devices.length===1?devices[0]:null);
if (!id || !devices.includes(id)) throw Error("请启动一个模拟器，或指定设备编号。可用设备 "+devices.join(", "));
const device = (...args)=>run("-s",id,...args);
const app="org.local.qingyue.debug";
if(process.argv.includes("--install")){
  const apk=path.resolve("../app/build/outputs/apk/debug/app-debug.apk");
  console.log(device("install","--no-incremental","-r",apk));
}
if(!device("shell","pm","path",app).includes("package:"))throw Error("请先用 Android Studio 运行一次 app");
const server=await createServer({
  root:web,
  server:{host:"127.0.0.1",port:5178,strictPort:true,fs:{strict:true,allow:[web]}},
  optimizeDeps:{entries:["src/index.tsx"],esbuildOptions:{target:"chrome113"}}
});
await server.listen();
let mapped=false;
function launch(live){
  console.log(device("shell","am","start","-W","-f","0x10008000","-n",app+"/org.local.qingyue.Shelf","--ez","livePreview",String(live)));
}
async function stop(){
  if(mapped){
    mapped=false;
    try{device("reverse","--remove","tcp:5178");launch(false)}catch{}
  }
  await server.close();
}
try{
  device("reverse","tcp:5178","tcp:5178");
  mapped=true;
  launch(true);
  console.log("已启动实时预览。保存 QingYueLocal/src 下的修改，按 Ctrl+C 退出。");
  process.once("SIGINT",async()=>{await stop();process.exit()});
}catch(e){await stop();throw e}



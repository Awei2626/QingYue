const http=require("node:http"),files=new Map();
http.createServer((r,s)=>{
 const chunks=[];
 r.on("data",d=>chunks.push(d));
 r.on("end",()=>{
  if(r.headers.authorization!=="Basic dTpw"){s.writeHead(401);return s.end()}
  if(r.method==="PUT")files.set(r.url,Buffer.concat(chunks));
  console.log(r.method,r.url.slice(0,22),files.get(r.url)?.length);
  s.writeHead(files.has(r.url)?200:404);s.end(files.get(r.url));
 });
}).listen(19441,"127.0.0.1");

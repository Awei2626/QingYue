import Book from "../../models/Book";
import BookUtil from "../../utils/file/bookUtil";
import CoverUtil from "../../utils/file/coverUtil";
import DatabaseService from "../../utils/storage/databaseService";
import {ConfigService as config,CollectionUtil} from "../../qingyue";

export const orders=["最近导入","最近阅读","书名","作者","文件大小","阅读进度"];
export function fileSize(n:number){
  return n>=1048576?(n/1048576).toFixed(1)+" MB":n>=1024?Math.round(n/1024)+" KB":(n||0)+" B";
}
export function readGroups():Map<string,string[]>{
  const groups:Record<string,string[]>=config.getAllMapConfig("shelfList")||{};
  return new Map(Object.entries(groups).filter(([,items])=>Array.isArray(items)));
}
export function setGroup(name:string,items:string[]){
  config.setOneMapConfig(name,items,"shelfList");
}
export async function purge(book:Book){
  const {key,format}=book;
  if(!config.getAllListConfig("deletedBooks").includes(key))throw Error("请先移入回收站");
  await DatabaseService.deleteRecordsByBookKey(key,"bookmarks");
  await DatabaseService.deleteRecordsByBookKey(key,"notes");
  await DatabaseService.deleteRecord(key,"books");
  for(const list of ["favoriteBooks","topBooks","recentBooks","deletedBooks"])config.deleteListConfig(key,list);
  config.deleteFromAllMapConfig(key,"shelfList");
  for(const field of ["recordLocation","pdfCrop","readingTime"])config.deleteObjectConfig(key,field);
  new CollectionUtil(config).removeBooksFromAllCollections([key]);
  await BookUtil.deleteBook(key,format);
  await CoverUtil.deleteCover(key);
  await BookUtil.deleteBook("cache-"+key,"zip");
}
export async function coverImage(file:File){
  const image=await createImageBitmap(file);
  try{
    const canvas=document.createElement("canvas");
    const ratio=Math.min(1,600/image.width,900/image.height);
    canvas.width=Math.max(1,Math.round(image.width*ratio));
    canvas.height=Math.max(1,Math.round(image.height*ratio));
    const ctx=canvas.getContext("2d")!;
    ctx.fillStyle="#fff";
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    return canvas.toDataURL("image/jpeg",0.85);
  }finally{image.close()}
}

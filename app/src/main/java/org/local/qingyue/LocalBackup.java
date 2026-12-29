package org.local.qingyue;

import android.app.*;
import android.content.*;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Base64;
import android.webkit.*;
import java.io.*;
import java.util.zip.*;

// This grant is for writing new snapshots only. The live library stays in WebView.
final class LocalBackup {
 static final int PICK=21;
 private static final String KEY="backupTree";
 private static final int RW=Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
 private final Shelf app;
 private final ContentResolver resolver;
 private final SharedPreferences prefs;
 private final int theme;

 LocalBackup(Shelf owner){
  app=owner;resolver=app.getContentResolver();prefs=app.getPreferences(0);
  theme="轻阅 · 夜间书架".equals(app.web.getTitle())?
    android.R.style.Theme_Material_Dialog_Alert:android.R.style.Theme_Material_Light_Dialog_Alert;
 }
 void show(){
  String saved=prefs.getString(KEY,null);
  Uri tree=saved==null?null:Uri.parse(saved);
  boolean allowed=false;
  for(UriPermission grant:resolver.getPersistedUriPermissions()){
   if(grant.getUri().equals(tree)&&grant.isWritePermission()&&grant.isReadPermission())allowed=true;
  }
  String info="书库保留在应用内。每次备份会新建一个未加密的 ZIP，包含图书原文件、进度、书签和笔记，不含回收站。请选择私人文件夹。";
  AlertDialog.Builder box=new AlertDialog.Builder(app,theme).setTitle("本地备份").setNegativeButton("取消",null);
  if(allowed){
   info+="\n\n备份目录\n"+DocumentsContract.getTreeDocumentId(tree);
   box.setPositiveButton("立即备份",(d,i)->write(tree))
      .setNeutralButton("管理目录",(d,i)->new AlertDialog.Builder(app,theme)
        .setTitle("管理备份目录").setItems(new String[]{"更换目录并备份","取消目录授权，保留已有文件"},(dialog,n)->{
          if(n==0)pick();
          else {release(tree);prefs.edit().remove(KEY).apply();app.toast("已取消目录授权");}
        }).show());
  }else{
   if(saved!=null)info+="\n\n原目录授权已失效，请重新选择。";
   box.setPositiveButton("选择文件夹并备份",(d,i)->pick());
  }
  box.setMessage(info).show();
 }
 private void pick(){
  Intent picker=new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
    .addFlags(RW|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION|Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
  try{app.startActivityForResult(picker,PICK);}
  catch(ActivityNotFoundException e){app.toast("无法打开系统文件管理器，请检查系统文件应用是否启用");}
 }
 private void release(Uri tree){
  try{resolver.releasePersistableUriPermission(tree,RW);}catch(SecurityException ignored){}
 }
 void selected(Intent data){
  Uri tree=data.getData();
  if(tree==null||!"content".equals(tree.getScheme())||!DocumentsContract.isTreeUri(tree)||(data.getFlags()&RW)!=RW){
   app.toast("未取得目录读写权限，请在文档中选择可写的子文件夹");return;
  }
  try{
   resolver.takePersistableUriPermission(tree,RW);
   String old=prefs.getString(KEY,null);
   prefs.edit().putString(KEY,tree.toString()).apply();
   if(old!=null&&!tree.toString().equals(old))release(Uri.parse(old));
  }catch(SecurityException e){app.toast("此目录只能临时授权，本次将尝试备份");}
  write(tree);
 }
 private void write(Uri tree){
  String url=app.web.getUrl();
  if(url==null||!url.startsWith(app.home+"index.html#/manager")){app.toast("请返回书架重新备份");return;}
  new Snapshot(tree);
 }
 private final class Snapshot {
  final Uri tree;
  final WebMessagePort port;
  final ProgressDialog dialog;
  Uri created;
  ZipOutputStream zip;
  boolean ended;
  int count;
  final String filename="轻阅-"+new java.text.SimpleDateFormat("yyyyMMdd-HHmmss",java.util.Locale.ROOT).format(new java.util.Date())+".zip";
  Snapshot(Uri directory){
   tree=directory;
   dialog=new ProgressDialog(app,theme);
   dialog.setTitle("本地备份");dialog.setMessage("正在准备图书…");dialog.setCancelable(false);
   dialog.setButton(DialogInterface.BUTTON_NEGATIVE,"取消",(d,i)->finish("已取消备份",false));
   dialog.show();
   WebMessagePort[] pair=app.web.createWebMessageChannel();port=pair[0];
   port.setWebMessageCallback(new WebMessagePort.WebMessageCallback(){
    public void onMessage(WebMessagePort channel,WebMessage message){
     if(ended)return;
     String data=message.getData();
     if(data.startsWith("error ")){finish(data.substring(6),false);return;}
     if(data.startsWith("status "))dialog.setMessage(data.substring(7));
     app.worker.execute(()->{
      try{
       accept(data);
       app.runOnUiThread(()->{
        if(ended)return;
        if(data.equals("done"))finish("已保存 "+filename,true);
        else port.postMessage(new WebMessage("ok"));
       });
      }catch(Exception e){app.runOnUiThread(()->finish("备份失败，请检查目录权限和剩余空间。应用内数据未改动。",false));}
     });
    }
   });
   app.web.postWebMessage(new WebMessage("local-backup",new WebMessagePort[]{pair[1]}),Uri.parse(app.home));
  }
  void accept(String data)throws Exception{
   if(data.startsWith("status "))return;
   if(data.startsWith("put ")){
    if(zip==null){
     Uri dir=DocumentsContract.buildDocumentUriUsingTree(tree,DocumentsContract.getTreeDocumentId(tree));
     created=DocumentsContract.createDocument(resolver,dir,"application/zip",filename);
     if(created==null)throw new IOException();
     OutputStream stream=resolver.openOutputStream(created,"w");
     if(stream==null)throw new IOException();
     zip=new ZipOutputStream(new BufferedOutputStream(stream));
     zip.setLevel(1);
    }
    String name=data.substring(4).replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]","_").trim();
    if(name.isEmpty())throw new IOException();
    if(name.length()>80)name=name.substring(0,64)+name.substring(name.length()-16);
    if(!name.equals("QingYue-v1.json"))name="books/"+(++count)+"-"+name;
    zip.putNextEntry(new ZipEntry(name));
   }else if(data.startsWith("data "))zip.write(Base64.decode(data.substring(5),Base64.NO_WRAP));
   else if(data.equals("send"))zip.closeEntry();
   else if(data.equals("done")){zip.close();zip=null;}
   else throw new IOException();
  }
  void finish(String info,boolean success){
   if(ended)return;
   ended=true;port.close();dialog.dismiss();app.toast(info);
   app.worker.execute(()->{
    try{if(zip!=null)zip.close();}catch(IOException ignored){}
    if(!success&&created!=null)try{DocumentsContract.deleteDocument(resolver,created);}catch(Exception ignored){}
   });
  }
 }
}

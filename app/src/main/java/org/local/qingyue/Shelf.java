package org.local.qingyue;
import android.app.*;
import android.os.*;
import android.view.*;
import android.widget.*;
import android.webkit.*;
import android.content.*;
import android.net.Uri;
import android.util.Base64;
import java.io.*;
import java.util.concurrent.*;

public class Shelf extends Activity {
 String home="https://appassets.androidplatform.net/";
 BookTransfer transfer;
 class BookTransfer {
  WebMessagePort port;
  OutputStream output;
  File cached;
  String name;
  boolean sharing;
  BookTransfer(boolean share){
   sharing=share;
   WebMessagePort[] pair=web.createWebMessageChannel();
   port=pair[0];
   port.setWebMessageCallback(new WebMessagePort.WebMessageCallback(){
    public void onMessage(WebMessagePort p,WebMessage message){
     if(transfer!=BookTransfer.this)return;
     String data=message.getData();
     if(data.startsWith("put ")&&name==null){
      name=data.substring(4).replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]","_").trim();
      if(name.length()>64)name=name.substring(0,48)+name.substring(name.length()-16);
      if(!name.matches(".+\\.[a-zA-Z0-9]{1,10}")){finishTransfer("文件名无效");return;}
      if(sharing)start(null);
      else try{
       startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
         .setType(BookShare.mime(name)).putExtra(Intent.EXTRA_TITLE,name),19);
      }catch(Exception e){finishTransfer("无法打开文件选择器");}
     }else if(data.startsWith("error "))finishTransfer(data.substring(6));
     else worker.execute(()->{
      try{
       if(data.equals("send")){
        output.close();
        runOnUiThread(()->{
         if(sharing){
          Uri uri=new Uri.Builder().scheme("content").authority(getPackageName()+".share").appendPath(cached.getName()).build();
          Intent send=new Intent(Intent.ACTION_SEND).setType(BookShare.mime(name)).putExtra(Intent.EXTRA_STREAM,uri)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
          send.setClipData(ClipData.newRawUri(name,uri));
          try{startActivity(Intent.createChooser(send,"分享图书"));cached=null;}
          catch(Exception e){finishTransfer("无法打开分享面板");return;}
         }
         finishTransfer(sharing?null:"已导出图书");
        });
       }else if(data.startsWith("data ")){
        output.write(Base64.decode(data.substring(5),Base64.DEFAULT));ack();
       }else throw new IOException();
      }catch(Exception e){runOnUiThread(()->finishTransfer("写入失败，请检查剩余空间"));}
     });
    }
   });
   web.postWebMessage(new WebMessage("book-transfer",new WebMessagePort[]{pair[1]}),Uri.parse(home));
  }
  void start(Uri target){
   worker.execute(()->{
    try{
     if(sharing){
      File dir=new File(getCacheDir(),"shares");dir.mkdirs();
      File[] files=dir.listFiles();
      if(files!=null)for(File f:files)if(System.currentTimeMillis()-f.lastModified()>86400000L)f.delete();
      cached=new File(dir,java.util.UUID.randomUUID()+"_"+name);
      output=new FileOutputStream(cached);
     }else output=getContentResolver().openOutputStream(target,"wt");
     if(output==null)throw new IOException();
     ack();
    }catch(Exception e){runOnUiThread(()->finishTransfer("无法写入文件"));}
   });
  }
  void ack(){runOnUiThread(()->{if(transfer==this)port.postMessage(new WebMessage("ok"));});}
  void finishTransfer(String info){
   if(transfer!=this)return;
   transfer=null;
   port.close();
   worker.execute(()->{
    try{if(output!=null)output.close();}catch(IOException ignored){}
    if(cached!=null)cached.delete();
   });
   if(info!=null)toast(info);
  }
 }
 WebView web;
 WebMessagePort readerPort;
 PageTurn turn;
 int paper=0xfffaf9f5;
 boolean immersive;
 boolean volumePaging;
 boolean reading(){
  String url=web.getUrl();
  return url!=null && url.startsWith(home) && url.matches(".*#/[^/]+/[^?]+[?].*file=.*");
 }
 void readerSettings(float brightness,boolean awake,boolean volume,int color){
  volumePaging=volume;
  if(!reading()&&getRequestedOrientation()!=-1)setRequestedOrientation(-1);
  if(brightness<0&&!reading()){immersive=false;if(turn!=null)turn.clear();}
  paper=color;
  web.setKeepScreenOn(awake);
  WindowManager.LayoutParams params=getWindow().getAttributes();
  params.screenBrightness=brightness;
  getWindow().setAttributes(params);
  boolean dark=android.graphics.Color.luminance(color)<0.4;
  ((View)web.getParent()).setBackgroundColor(color);
  getWindow().getDecorView().setSystemUiVisibility((dark?0:View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR)
    |(immersive?View.SYSTEM_UI_FLAG_FULLSCREEN|View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY:0));
  getWindow().setStatusBarColor(color);
  getWindow().setNavigationBarColor(color);
 }
 void connectReader(){
  if(readerPort!=null)readerPort.close();
  WebMessagePort[] pair=web.createWebMessageChannel();
  readerPort=pair[0];
  readerPort.setWebMessageCallback(new WebMessagePort.WebMessageCallback(){
   public void onMessage(WebMessagePort port,WebMessage msg){
    if(port!=readerPort)return;
    if("haptic".equals(msg.getData())){
     web.performHapticFeedback(android.view.HapticFeedbackConstants.VIRTUAL_KEY);
     return;
    }
    if("reset".equals(msg.getData())){
     if(getRequestedOrientation()!=-1)setRequestedOrientation(-1);
     immersive=false;if(turn!=null)turn.clear();readerSettings(-1,false,false,0xfffaf9f5);
     return;
    }
    if(!reading())return;
    try{
     org.json.JSONObject event=new org.json.JSONObject(msg.getData());
     if(event.has("leaf")){
      if(turn==null)turn=new PageTurn(web);
      switch(event.getString("leaf")){
       case "demo":
       case "start":
        turn.begin(event.getString("style"),event.optInt("dir",1),(float)event.optDouble("y",.5),paper,event.optInt("speed",100),event.optInt("shadow",100));
        if("demo".equals(event.getString("leaf")))turn.ready(true);
        else port.postMessage(new WebMessage("captured"));
        break;
       case "drag":turn.drag((float)event.getDouble("amount"));break;
       case "prepared":turn.ready(false);break;
       case "done":turn.ready(true);break;
       case "cancel":turn.end(false);break;
      }
      return;
     }
     String orientation=event.optString("orientation","auto");
     int wanted="portrait".equals(orientation)?1:"landscape".equals(orientation)?0:-1;
     if(getRequestedOrientation()!=wanted)setRequestedOrientation(wanted);
     immersive=event.optBoolean("immersive",false);
     int battery=getSystemService(BatteryManager.class).getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
     if(battery>=0&&battery<=100)port.postMessage(new WebMessage(String.valueOf(battery)));
     org.json.JSONObject o=event;
     int value=o.getInt("brightness");
     int color=android.graphics.Color.parseColor(o.getString("color"));
     readerSettings(value<0?-1:Math.max(0.04f,Math.min(1f,value/100f)),
       o.getBoolean("awake"),o.getBoolean("volume"),color);
    }catch(Exception ignored){}
   }
  });
  web.postWebMessage(new WebMessage("reader-controls",new WebMessagePort[]{pair[1]}),Uri.parse(home));
 }
 @Override public boolean dispatchKeyEvent(KeyEvent event){
  int key=event.getKeyCode();
  if(volumePaging && (key==KeyEvent.KEYCODE_VOLUME_DOWN || key==KeyEvent.KEYCODE_VOLUME_UP) && reading()){
   if(event.getAction()==KeyEvent.ACTION_DOWN && event.getRepeatCount()==0)
    web.evaluateJavascript(key==KeyEvent.KEYCODE_VOLUME_DOWN?"window.readerTurn?.(1)":"window.readerTurn?.(-1)",null);
   return true;
  }
  return super.dispatchKeyEvent(event);
 }

 private Uri incoming;
 private void offerBook(Intent intent){
  Uri book;
  if(Intent.ACTION_VIEW.equals(intent.getAction()))book=intent.getData();
  else if(Intent.ACTION_SEND.equals(intent.getAction())){
   Object stream=intent.getParcelableExtra(Intent.EXTRA_STREAM);
   if(!(stream instanceof Uri))return;
   book=(Uri)stream;
  }else return;
  if(book==null||!"content".equals(book.getScheme())||(getPackageName()+".share").equals(book.getAuthority())
    ||checkUriPermission(book,android.os.Process.myPid(),android.os.Process.myUid(),Intent.FLAG_GRANT_READ_URI_PERMISSION)!=android.content.pm.PackageManager.PERMISSION_GRANTED){
   toast("未获得文件读取权限，请从书架导入");return;
  }
  incoming=book;
  if(web.getUrl()!=null&&web.getUrl().startsWith(home)&&!web.getUrl().contains("#/manager"))
   web.loadUrl(home+"index.html#/manager/home");
  deliverBook(book,60);
 }
 private void deliverBook(Uri book,int attempts){
  if(incoming!=book||isFinishing()||isDestroyed())return;
  if(attempts==0){incoming=null;toast("请点书架右上角的加号导入");return;}
  Runnable retry=()->web.postDelayed(()->deliverBook(book,attempts-1),250);
  if(web.getUrl()!=null&&web.getUrl().startsWith(home)&&web.getUrl().contains("#/manager")){
   web.evaluateJavascript("window.offerShelfBook?.() || false",r->{if(!"true".equals(r))retry.run();});
  }else retry.run();
 }
 @Override protected void onNewIntent(Intent intent){
  super.onNewIntent(intent);
  offerBook(intent);
 }
 ValueCallback<Uri[]> files;
 final ExecutorService worker=Executors.newSingleThreadExecutor();
 void toast(String s){Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
 public void onCreate(Bundle state){
  super.onCreate(state);
  boolean live=BuildConfig.DEBUG && getIntent().getBooleanExtra("livePreview",false);
  if(BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true);
  if(live) home="http://127.0.0.1:5178/";
  LinearLayout root=new LinearLayout(this);
  root.setOrientation(LinearLayout.VERTICAL);
  root.setOnApplyWindowInsetsListener((v,i)->{
   int left=i.getSystemWindowInsetLeft(),top=i.getSystemWindowInsetTop();
   int right=i.getSystemWindowInsetRight(),bottom=i.getSystemWindowInsetBottom();
   if(android.os.Build.VERSION.SDK_INT>=28 && i.getDisplayCutout()!=null){
    android.view.DisplayCutout cut=i.getDisplayCutout();
    left=Math.max(left,cut.getSafeInsetLeft());right=Math.max(right,cut.getSafeInsetRight());
    top=Math.max(top,cut.getSafeInsetTop());bottom=Math.max(bottom,cut.getSafeInsetBottom());
   }
   v.setPadding(left,top,right,bottom);
   return i;
  });
  root.setBackgroundResource(R.drawable.launch);
  getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
  getWindow().setStatusBarColor(0xfffaf9f5);
  getWindow().setNavigationBarColor(0xfffaf9f5);
  web=new WebView(this);root.addView(web,new LinearLayout.LayoutParams(-1,0,1));setContentView(root);
  web.setBackgroundColor(android.graphics.Color.TRANSPARENT);
  web.setOnTouchListener((v,event)->{
   int action=event.getActionMasked();
   if(readerPort!=null && (action==MotionEvent.ACTION_UP||action==MotionEvent.ACTION_CANCEL)){
    readerPort.postMessage(new WebMessage("release"));
   }
   return false;
  });
  WebSettings w=web.getSettings();
  w.setJavaScriptEnabled(true);w.setDomStorageEnabled(true);w.setAllowFileAccess(false);w.setAllowContentAccess(false);
  w.setUseWideViewPort(true);w.setLoadWithOverviewMode(true);w.setBuiltInZoomControls(true);w.setDisplayZoomControls(false);
  web.setWebChromeClient(new WebChromeClient(){
   @Override public void onReceivedTitle(WebView view,String title){
    if(reading())return;
    boolean night="轻阅 · 夜间书架".equals(title);
    int color=night?0xff172321:0xfffaf9f5;
    root.setBackgroundColor(color);
    getWindow().getDecorView().setSystemUiVisibility(night?0:View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
    getWindow().setStatusBarColor(color);
    getWindow().setNavigationBarColor(color);
   }
   public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> cb,FileChooserParams p){
    if(incoming!=null&&view.getUrl()!=null&&view.getUrl().startsWith(home)&&view.getUrl().contains("#/manager")
      &&p.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE){
     Uri book=incoming;incoming=null;cb.onReceiveValue(new Uri[]{book});return true;
    }
    if(files!=null)files.onReceiveValue(null);files=cb;
    Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
    for(String accept:p.getAcceptTypes())if("image/*".equals(accept))intent.setType(accept);
    intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,p.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE);
    try{startActivityForResult(intent,8);}
    catch(ActivityNotFoundException e){files=null;cb.onReceiveValue(null);toast("无法打开系统文件选择器");}
    return true;
   }
  });
  web.setWebViewClient(new WebViewClient(){
   @Override public void onPageFinished(WebView view,String url){
    if(url.startsWith(home)){
     view.setBackgroundColor(getColor(android.R.color.background_light));
     connectReader();
    }
   }
   @Override public void doUpdateVisitedHistory(WebView view,String url,boolean reload){
    if(!reading())readerSettings(-1,false,false,0xfffaf9f5);
   }
   public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){
    String request=r.getUrl().toString();
    if(r.isForMainFrame() && r.hasGesture() && "https://github.com/Awei2626/QingYue".equals(request)
       && v.getUrl()!=null && v.getUrl().startsWith(home+"index.html#/manager")){
     try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); }
     catch(ActivityNotFoundException | SecurityException e){ toast("无法打开项目地址，请检查浏览器"); }
     return true;
    }
    if(r.isForMainFrame()&&r.hasGesture()&&"qingyue://backup".equals(request)
       &&v.getUrl()!=null&&v.getUrl().startsWith(home+"index.html#/manager")){
     new LocalBackup(Shelf.this).show();
     return true;
    }
    if(r.isForMainFrame()&&"qingyue://cancel-import".equals(request)){incoming=null;return true;}
    if(r.isForMainFrame()&&r.hasGesture()&&v.getUrl()!=null&&v.getUrl().startsWith(home)&&v.getUrl().contains("#/manager")
       &&("qingyue://export".equals(request)||"qingyue://share".equals(request))){
     if(transfer==null)transfer=new BookTransfer(request.endsWith("share"));
     else toast("正在准备图书，请稍候");
     return true;
    }
    return r.isForMainFrame()&&!r.getUrl().toString().startsWith(home);
   }

   public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
    Uri u=r.getUrl();
    if(u.toString().startsWith(home)){
     if(live) return null;
     String path=u.getPath().substring(1);if(path.isEmpty())path="index.html";
     String ext=path.substring(path.lastIndexOf('.')+1);
     String type=MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
     if(ext.equals("js")||ext.equals("mjs"))type="application/javascript";
     if(ext.equals("wasm"))type="application/wasm";
     if(ext.equals("css"))type="text/css";
     if(ext.equals("svg"))type="image/svg+xml";
     if(type==null)type="application/octet-stream";
     try{if(!path.contains(".."))return new WebResourceResponse(type,null,getAssets().open(path));}catch(IOException ignored){}
    }
    return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",null,new ByteArrayInputStream(new byte[0]));
   }
  });
  web.loadUrl(home+"index.html");
  if(state==null)offerBook(getIntent());
 }
 protected void onActivityResult(int code,int result,Intent d){
  super.onActivityResult(code,result,d);
  if(code==LocalBackup.PICK){
   if(result==RESULT_OK&&d!=null)new LocalBackup(this).selected(d);
   return;
  }
  if(code==19&&transfer!=null){
   Uri target=result==RESULT_OK&&d!=null?d.getData():null;
   if(target==null||!"content".equals(target.getScheme()))transfer.finishTransfer(null);
   else transfer.start(target);
   return;
  }
  if(code!=8||files==null)return;
  Uri[] uris=null;
  if(result==RESULT_OK&&d!=null){
   ClipData clip=d.getClipData();
   if(clip!=null){uris=new Uri[clip.getItemCount()];for(int i=0;i<uris.length;i++)uris[i]=clip.getItemAt(i).getUri();}
   else if(d.getData()!=null)uris=new Uri[]{d.getData()};
   if(uris!=null)for(Uri u:uris)if(u==null||!"content".equals(u.getScheme())){uris=null;break;}
  }
  files.onReceiveValue(uris);files=null;
 }
 public void onBackPressed(){
  if(reading()){
   web.evaluateJavascript("window.readerBack?.() || false", result -> {
    if(!"true".equals(result) && reading())web.loadUrl(home+"index.html#/manager/home");
   });
  }
  else if(web.getUrl()!=null&&!web.getUrl().contains("#/manager"))web.loadUrl(home+"index.html#/manager/home");
  else web.evaluateJavascript("window.shelfBack?.() || false", result -> { if(!"true".equals(result)) moveTaskToBack(true); });
 }
}

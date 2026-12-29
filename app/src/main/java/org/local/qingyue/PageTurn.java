package org.local.qingyue;

import android.animation.*;
import android.graphics.*;
import android.graphics.drawable.Drawable;
import android.webkit.WebView;
import android.view.animation.DecelerateInterpolator;

// The overlay lives only for a page turn. The WebView owns the actual reading position.
final class PageTurn extends Drawable {
 private static final int X=68,Y=18;
 private final float[] mesh=new float[(X+1)*(Y+1)*2];
 private final int[] light=new int[(X+1)*(Y+1)];
 private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
 private final WebView view;
 private Bitmap page,next;
 private String effect;
 private float progress,tilt,speed,shadowStrength;
 private int direction,paper;
 private boolean revealing;
 private ValueAnimator motion;
 private final Runnable timeout=this::clear;
 PageTurn(WebView view){this.view=view;}
 void clear(){
  view.removeCallbacks(timeout);
  if(motion!=null){motion.removeAllListeners();motion.cancel();motion=null;}
  view.getOverlay().remove(this);
  page=null;next=null;
 }
 void begin(String style,int dir,float height,int color,int rate,int shadow){
  shadowStrength=Math.max(0,Math.min(150,shadow))/100f;
  speed=Math.max(50,Math.min(200,rate))/100f;
  clear();
  int w=view.getWidth(),h=view.getHeight();
  if(w<=0||h<=0)return;
  float scale=Math.min(1f,1800f/Math.max(w,h));
  page=Bitmap.createBitmap(Math.round(w*scale),Math.round(h*scale),Bitmap.Config.ARGB_8888);
  Canvas target=new Canvas(page);
  target.scale(scale,scale);
  view.draw(target);
  effect=style;direction=dir;paper=color;progress=0;revealing=false;
  tilt=(height-.5f)*.22f;
  setBounds(0,0,w,h);
  view.getOverlay().add(this);
  view.postDelayed(timeout,5000);
 }
 void drag(float amount){
  if(page==null||motion!=null)return;
  float nextProgress=Math.min(.98f,Math.max(0,amount));
  if(Math.abs(progress-nextProgress)<.001f)return;
  progress=nextProgress;
  invalidateSelf();
 }
 void ready(boolean commit){
  // A JS animation frame can precede the WebView compositor's new page.
  Bitmap outgoing=page;
  view.postVisualStateCallback(0,new WebView.VisualStateCallback(){
   @Override public void onComplete(long id){
    if(page==null||page!=outgoing||motion!=null)return;
    if(next==null&&"slide".equals(effect))captureNext();
    if(commit)end(true);
    else invalidateSelf();
   }
  });
 }
 private void captureNext(){
  if(view.getWidth()>0&&view.getHeight()>0){
   view.getOverlay().remove(this);
   next=Bitmap.createBitmap(page.getWidth(),page.getHeight(),Bitmap.Config.ARGB_8888);
   Canvas target=new Canvas(next);
   target.scale((float)next.getWidth()/view.getWidth(),(float)next.getHeight()/view.getHeight());
   view.draw(target);
   view.getOverlay().add(this);
  }
 }
 void end(boolean commit){
  if(page==null||motion!=null)return;
  revealing=commit;
  motion=ValueAnimator.ofFloat(progress,commit?1:0);
  motion.setDuration((long)(((commit?65:100)+(commit?1-progress:progress)*("flip".equals(effect)?310:180))/speed));
  motion.setInterpolator(commit?new DecelerateInterpolator():new android.view.animation.AccelerateDecelerateInterpolator());
  motion.addUpdateListener(a->{progress=(float)a.getAnimatedValue();invalidateSelf();});
  motion.addListener(new AnimatorListenerAdapter(){
   public void onAnimationEnd(Animator a){clear();}
  });
  motion.start();
 }
 public void draw(Canvas c){
  if(page==null)return;
  int w=getBounds().width(),h=getBounds().height();
  if(!revealing&&"slide".equals(effect))c.drawColor(paper);
  if(!"flip".equals(effect)){
   float offset=-direction*w*progress;
   if(next!=null){
    float shift=offset+direction*w;
    c.drawBitmap(next,null,new RectF(shift,0,w+shift,h),paint);
   }
   c.drawBitmap(page,null,new RectF(offset,0,w+offset,h),paint);
   shadow(c,direction>0?w+offset:offset,h,w*.04f*direction);
   return;
  }
  // Map the sheet to a cylinder at the fold, then continue along the reverse face.
  float bend=(float)Math.sin(Math.PI*progress);
  float radius=w*(.012f+.074f*bend*(1-.45f*Math.abs(tilt)));
  float slope=tilt*bend;
  float fold=w*(1-progress)-radius*1.6f*progress;
  int k=0;
  for(int j=0;j<=Y;j++)for(int i=0;i<=X;i++){
   float y=h*j/(float)Y, x=w*i/(float)X;
   float d=x-fold-slope*(y-h*.5f);
   float angle=Math.min((float)Math.PI,Math.max(0,d/radius));
   float shift=d<=0?0:d-radius*(float)Math.sin(angle)+Math.max(0,d-radius*(float)Math.PI);
   shift/=1+slope*slope;
   mesh[k*2]=direction>0?x-shift:w-x+shift;
   mesh[k*2+1]=y+slope*shift;
   int shade=(int)(255-shadowStrength*(62*Math.sin(angle)+20*angle/Math.PI));
   light[k++]=Color.rgb(shade,shade,shade);
  }
  if(direction<0){
   for(int j=0;j<=Y;j++)for(int i=0;i<X/2;i++){
    int a=j*(X+1)+i,b=j*(X+1)+X-i;
    int col=light[a];light[a]=light[b];light[b]=col;
    for(int t=0;t<2;t++){float f=mesh[2*a+t];mesh[2*a+t]=mesh[2*b+t];mesh[2*b+t]=f;}
   }
  }
  c.save();
  float edge=fold+radius;
  if(direction<0){c.translate(w,0);c.scale(-1,1);}
  c.skew(slope,0);shadow(c,edge-slope*h*.5f,h,w*.08f);c.restore();
  c.drawBitmapMesh(page,X,Y,mesh,0,light,0,paint);
  // The reverse side of the paper should only show a faint impression of the ink.
  if(progress>.015f){
   c.save();
   if(direction<0){c.translate(w,0);c.scale(-1,1);}
   c.skew(slope,0);
   float right=edge-slope*h*.5f;
   float left=2*fold-w+(float)Math.PI*radius;
   float fade=Math.min(1f,progress*10);
   int alpha=(int)(244*fade);
   int tint=(paper&0xffffff)|(alpha<<24);
   if(left<edge){
    Path back=new Path();
    back.moveTo(left-slope*h,0);back.lineTo(right,0);back.lineTo(right,h);back.lineTo(left,h);back.close();
    paint.setColor(tint);c.drawPath(back,paint);paint.setColor(Color.WHITE);
    c.clipPath(back);
    paint.setShader(new LinearGradient(right-radius*1.6f,0,right,0,new int[]{0,0x22ffffff,(int)(64*shadowStrength)<<24},null,Shader.TileMode.CLAMP));
    c.drawRect(right-radius*1.6f,0,right,h,paint);paint.setShader(null);
   }
   c.restore();
  }
 }
 void shadow(Canvas c,float edge,float h,float width){
  if(shadowStrength==0)return;
  paint.setShader(new LinearGradient(edge,0,edge+width,0,(int)(54*shadowStrength)<<24,0,Shader.TileMode.CLAMP));
  c.drawRect(Math.min(edge,edge+width),0,Math.max(edge,edge+width),h,paint);
  paint.setShader(null);
 }
 public void setAlpha(int alpha){paint.setAlpha(alpha);}
 public void setColorFilter(ColorFilter f){paint.setColorFilter(f);}
 public int getOpacity(){return PixelFormat.TRANSLUCENT;}
}

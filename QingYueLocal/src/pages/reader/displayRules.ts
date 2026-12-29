export const defaults21={
 indent:-1,weight:0,ink:100,titleSize:0,titleFont:0,titleAlign:0,folioSize:12,folioAlpha:58,folioColor:"",
 texture:0,blur:0,zoom:100,x:50,y:50,split:false,right:20,
 schedule:false,start:"22:00",end:"07:00",independentNight:false,
 shadow:100,distance:16,edges:[] as number[],menu:["目录","排版","亮度","日夜"],hidden:[] as string[]
};
export type DisplayPrefs=typeof defaults21;
export function atNight(now:string,start:string,end:string){
 return start>end?now>=start||now<end:now>=start&&now<end;
}
export function inBorder(x:number,y:number,w:number,h:number,edges:number[]){
 return [x,w-x,y,h-y].some((d,i)=>d<edges[i]);
}
export function preset(index:number){
 const [size,line,paragraph,letter,inset,top,bottom]=[[16,1.45,2,0,12,37,37],[18,1.75,6,.5,20,41,39],[21,2,10,1,28,55,51]][index];
 return {size,line,paragraph,letter,inset,top,bottom};
}

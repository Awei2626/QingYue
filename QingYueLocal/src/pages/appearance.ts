export const accents = {"松青":"#176357","靛蓝":"#365ba0","陶土":"#a64d32","暮紫":"#76528d","莓红":"#a53c60"};
export function palette(value:string|null){
  const color=value && /^#[0-9a-f]{6}$/i.test(value)?value:accents.松青;
  const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
  function luminance(channels:number[]){
    return channels.reduce((sum,n,i)=>{
      const x=n/255;
      return sum+[.2126,.7152,.0722][i]*(x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
    },0);
  }
  // Keep controls readable even when the chosen swatch is near white or black.
  function shade(target:number,light:boolean){
    let channels=rgb;
    while(light?luminance(channels)<.56:luminance(channels)>.14){
      channels=channels.map(n=>Math.round(.9*n+.1*target));
    }
    return "rgb("+channels.join(",")+")";
  }
  const primary=shade(0,false),bright=shade(255,true);
  return {color,primary,bright};
}
export function applyAccent(value:string|null){
  const {primary,bright}=palette(value);
  document.documentElement.style.setProperty("--primary",primary);
  document.documentElement.style.setProperty("--bright",bright);
}

// Compare tight, normalized silhouettes only when OCR cannot resolve a name.
function silhouette(image: ImageData, floor: number) {
  const {width:w,height:h,data}=image;
  const ink=(x:number,y:number)=>Math.max(0,data[(y*w+x)*4+1]-floor);
  let left=w,right=-1,top=h,bottom=-1;
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(ink(x,y)>30){
    left=Math.min(left,x);right=Math.max(right,x);
    top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  if(right-left<6||bottom-top<6)return null;
  const values:number[]=[];
  for(let j=0;j<16;j++)for(let i=0;i<32;i++){
    const x=left+(right-left)*i/31,y=top+(bottom-top)*j/15;
    const u=Math.floor(x),v=Math.floor(y),a=x-u,b=y-v;
    const row=(r:number)=>ink(u,r)*(1-a)+ink(Math.ceil(x),r)*a;
    values.push(row(v)*(1-b)+row(Math.ceil(y))*b);
  }
  const norm=Math.sqrt(values.reduce((s,t)=>s+t*t,0));
  return values.map(t=>t/norm);
}
export function visualMatcher(src:HTMLCanvasElement, names:string[]){
  const canvas=document.createElement("canvas");
  canvas.width=200;canvas.height=40;
  const g=canvas.getContext("2d")!,ctx=src.getContext("2d")!;
  const refs=names.filter(n=>/^[가-힣]{2,6}$/.test(n)).map(name=>{

    g.fillStyle="black";g.fillRect(0,0,200,40);
    g.font='bold 24px "Malgun Gothic", sans-serif';
    g.fillStyle="white";g.fillText(name,2,30);
    return {name,vec:silhouette(g.getImageData(0,0,200,40),20)};
  });
  return ({x,y,k}:{x:number;y:number;k:number})=>{
    const ranks=refs.map(r=>({...r,score:0}));
    for(const offset of [81,83,85]){
      const v=silhouette(ctx.getImageData(Math.round(x+offset*k),Math.round(y-36*k),Math.round(142*k),Math.round(24*k)),65);
      if(!v)continue;
      for(const r of ranks)if(r.vec)r.score=Math.max(r.score,r.vec.reduce((s,t,i)=>s+t*v[i],0));
    }
    const [first, second]=ranks.sort((a,b)=>b.score-a.score);
    if (!first || !second) return;
    const margin=first.score-second.score;
    if (first.name.length>=4 && first.score>=0.67 && margin>=0.07) return first.name;
    if (first.score>=0.69 && margin>=0.02 && /^([가-힣])\1$/u.test(first.name)) return first.name;
  };
}

export type Photos={equip:string|null;heaven:string|null};
type Entry={tag:string;data:Photos;bytes:number};
const recent=new Map<number,Entry>();
const active=new Map<number,Promise<Photos>>();
let generation=0;
function clear(){
  recent.clear();
  active.clear();
  generation++;
}
if(typeof window!=="undefined"){
  window.addEventListener("pagehide",clear);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)clear()});
}

export function loadPhotos(id:number):Promise<Photos>{
  const existing=active.get(id);
  if(existing)return existing;
  const saved=recent.get(id),epoch=generation;
  const task=fetch("/api/members/"+id+"/preview",{
    cache:"no-store",headers:saved?{"If-None-Match":saved.tag}:{}
  }).then(async res=>{
    if(res.status===401||res.status===403)clear();
    if(res.status===304 && saved && epoch===generation)return saved.data;
    if(!res.ok)throw Error("Preview unavailable");
    const data:Photos=await res.json();
    const tag=res.headers.get("ETag");
    if(epoch!==generation)throw Error("Inactive page");
    recent.delete(id);
    if(tag){
      const bytes=(data.equip?.length??0)+(data.heaven?.length??0);
      recent.set(id,{tag,data,bytes});
      let size=Array.from(recent.values()).reduce((sum,item)=>sum+item.bytes,0);
      for(const [key,item] of recent){
        if(size<=4000000 && recent.size<=12)break;
        size-=item.bytes;
        recent.delete(key);
      }
    }
    return data;
  }).finally(()=>{if(active.get(id)===task)active.delete(id)});
  active.set(id,task);
  return task;
}

// One idle download per list visit, one at a time.
export function prepareVisible(root:HTMLElement){
  if(!window.IntersectionObserver || (navigator as Navigator & {connection?:{saveData:boolean}}).connection?.saveData)return;
  let remaining=1,timer=0,stopped=false;
  const visible=new Set<HTMLElement>();
  function schedule(){
    window.clearTimeout(timer);
    if(remaining && !stopped)timer=window.setTimeout(prepare,800);
  }
  async function prepare(){
    if(root.querySelectorAll('[data-preview-id]').length<=1 || document.hidden || active.size || stopped || !remaining)return;
    for(const el of visible){
      const id=Number(el.dataset.previewId);
      if(!el.isConnected || recent.has(id))continue;
      const r=el.getBoundingClientRect();
      if(!el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))continue;
      remaining--;
      try{await loadPhotos(id)}catch{return}
      if(!remaining)observer.disconnect();
      schedule();
      break;
    }
  }
  const observer=new IntersectionObserver(entries=>{
    for(const e of entries){
      const el=e.target as HTMLElement;
      if(e.intersectionRatio>=0.95)visible.add(el);else visible.delete(el);
    }
    schedule();
  },{threshold:0.95});
  root.querySelectorAll("[data-preview-id]").forEach(el=>observer.observe(el));
  return ()=>{stopped=true;observer.disconnect();window.clearTimeout(timer);clear()};
}

let lastIntent=0;
// Give explicit search priority over unrelated idle work. Keep authorization on open.
export function prepareMatch(root:HTMLElement,id:number){
  if((navigator as Navigator & {connection?:{saveData:boolean}}).connection?.saveData)return;
  const timer=window.setTimeout(()=>{
    if(document.hidden || active.size>=2 || active.has(id) || recent.has(id) || Date.now()-lastIntent<1200)return;
    const el=root.querySelector('[data-preview-id="'+id+'"]');
    if(!el)return;
    const r=el.getBoundingClientRect();
    if(!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))return;
    lastIntent=Date.now();
    void loadPhotos(id).catch(()=>{});
  },45);
  return ()=>clearTimeout(timer);
}

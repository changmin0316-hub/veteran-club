const assert=require('node:assert/strict')
const worlds='럭스 녹스 비타 마레 솔라'.split(' '), sides='피데스 호노르 모르스 돌로르 살루스 메투스'.split(' ')
const all=worlds.flatMap(w=>sides.map(f=>w+'_'+f))
const same=(a,b)=>assert.deepEqual([...a].sort(),[...b].sort())
const iso=n=>new Date(n).toISOString().slice(0,10)
module.exports=function parse({url,lines,tables},now=Date.now()){
 assert(/^https:\/\/forum\.netmarble\.com\/raven2\/view\/41\/\d+$/.test(url))
 assert(lines.some(x=>/주차 어비스 2층\/3층\/4층\/5층 매칭/.test(x)))
 function period(name){
 const rows=lines.filter(l=>l.startsWith('▪ 어비스 '+name+' 매칭 기간'))
 assert.equal(rows.length,1)
 const dates=[...rows[0].matchAll(/(?:(\d{4})년\s*)?(\d+)월\s*(\d+)일/g)]
 assert.equal(dates.length,2)
 const n=dates.map(([,y,m,d])=>{
 const year=new Date(now).getUTCFullYear()
 const t=[year-1,year,year+1].map(v=>Date.UTC(+(y||v),m-1,+d)).sort((a,b)=>Math.abs(a-now)-Math.abs(b-now))[0]
 assert(new Date(t).getUTCMonth()===m-1 && new Date(t).getUTCDay()===3)
 return t})
 assert(n[1]>n[0] && n[1]-n[0]<=28*864e5)
 return n.map(iso)}
 const two=period('2층'),three=period('3층'),group=period('3층 월드 그룹'),high=period('4층/5층')
 assert.deepEqual(two,high)
 assert(Date.parse(two[1])-Date.parse(two[0])===604800000)
 for(const p of [three,group])assert(p[0]<=two[0]&&p[1]>=two[1])
 const idx=tables.findIndex(t=>t.flat().includes('럭스_살루스'))
 assert(idx>=0)
 const [a,b,c,d]=tables.slice(idx,idx+4)
 const f2=[],f3=[]
 for(let i=0;i<5;i++){
 const y=Math.floor(i/2)*5,x=i%2*4
 assert.equal(a[y][i%2*2],'매칭'+(i+1))
 const g=[0,1,2].map(j=>{
 assert.equal(a[y+1][x+j],(j+1)+'그룹')
 return [a[y+2][x+j],a[y+3][x+j]].flatMap(v=>v.split('_'))})
 assert(g.every(v=>v.length===4&&v[0]!==v[2]&&v[0]===g[0][0]&&v[2]===g[0][2]))
 f2.push({m:i+1,g})
 const r=Math.floor(i/3)*6,k=i%3*3
 assert.equal(b[r][i%3*2],(i+1)+'그룹')
 f3.push([k,k+1].map(j=>[b[r+1][j],[2,3,4].map(h=>b[r+h][j])]))
 }
 same(f2.flatMap(m=>m.g.flatMap(([s,f,t,g])=>[s+'_'+f,t+'_'+g])),all)
 same(f3.flatMap(room=>room.flatMap(([w,fs])=>fs.map(f=>w+'_'+f))),all)
 function blocks(t,size){
 same(t[0][0].split(/,\s*/),worlds)
 same(t[2],sides)
 assert.deepEqual(t[1],Array.from({length:6/size},(_,i)=>i+1+'그룹'))
 return t[1].map((_,i)=>t[2].slice(i*size,i*size+size))}
 return {url,two,three,group,high,f2,f3,f4:blocks(c,2),f5:blocks(d,3)}
}

// One production build only. No public route, credentials, names or image data in logs.
const { PrismaClient, Prisma } = require('@prisma/client')
const sharp = require('sharp')
const {createHash}=require('node:crypto')
const digest=s=>createHash('sha256').update(s).digest('hex')
async function preview(row){
  const parts=/^data:image\/(jpeg|png|webp|gif);base64,/i.exec(row.v)
  if(!parts || row.v.length>3000000)throw Error('format')
  const raw=Buffer.from(row.v.slice(parts[0].length),'base64')
  const image=sharp(raw,{limitInputPixels:24000000,failOn:'error'})
  if((await image.metadata()).format!==parts[1].toLowerCase())throw Error('type')
  const small=await image.rotate().resize(480,600,{fit:'inside',withoutEnlargement:true})
    .webp({quality:74,effort:5}).toBuffer()
  const body=small.length<raw.length?'data:image/webp;base64,'+small.toString('base64'):row.v
  return Prisma.sql`(${row.id}::int,${row.k}::text,${body}::text,${raw.length}::int,${digest(row.v)}::text)`
}
async function fill(db){
  const missing=Prisma.sql`FROM "Member" m CROSS JOIN LATERAL
    (VALUES ('equip',m."equipImage"),('heaven',m."heavenImage")) AS s(k,v)
    WHERE octet_length(v)>0 AND NOT EXISTS
      (SELECT 1 FROM "PhotoPreview" p WHERE p."memberId"=m.id AND p.kind=s.k)`
  for(let i=0;i<60;i++){
    const rows=await db.$queryRaw`SELECT m.id,s.k,s.v ${missing} ORDER BY m.id,s.k LIMIT 6`
    if(!rows.length){console.log('Preview coverage complete');return}
    const values=[]
    for(const row of rows)values.push(await preview(row))
    // Lock only while rechecking the current content and inserting. Never update Member.
    await db.$executeRaw`WITH batch(id,k,body,n,hash) AS (VALUES ${Prisma.join(values)}),
      live AS MATERIALIZED (
        SELECT m.id,b.k,b.body,b.n FROM "Member" m JOIN batch b ON m.id=b.id
        WHERE encode(sha256(convert_to(CASE WHEN b.k='equip' THEN m."equipImage"
          ELSE m."heavenImage" END,'UTF8')),'hex')=b.hash ORDER BY m.id FOR UPDATE OF m
      )
      INSERT INTO "PhotoPreview" ("memberId",kind,body,"rawSize")
      SELECT id,k,body,n FROM live ON CONFLICT DO NOTHING`
  }
  throw Error('incomplete')
}
async function main(){
  if(process.env.VERCEL_ENV!=='production')return
  const url=new URL(process.env.DATABASE_URL)
  if(!/^ep-icy-lab-b7j4dm9e(-pooler)?\..+\.neon\.tech$/.test(url.hostname)||url.pathname!=='/neondb')throw Error('target')
  url.searchParams.set('pgbouncer','true')
  url.searchParams.set('connection_limit','1')
  const db=new PrismaClient({datasources:{db:{url:url.href}},log:[]})
  try{await fill(db)}finally{await db.$disconnect()}
}
if(require.main===module)main().catch(e=>{console.error('Photo migration stopped',e.code||'validation');process.exitCode=1})
module.exports={fill}

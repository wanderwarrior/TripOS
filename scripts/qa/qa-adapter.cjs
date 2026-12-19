const {PGlite}=require('@electric-sql/pglite')
const {PrismaClient}=require('./dist/client')
const db=new PGlite()
const ok=value=>({ok:true,value,map:f=>ok(f(value)),flatMap:f=>f(value)})
const query=async ({sql,args})=>{
 try{return await db.query(sql,args,{rowMode:"array",parsers:{1114:text=>new Date(text.replace(" ","T")+"Z")}})}catch(e){console.error('DB error',e.message,sql.slice(0,180));throw e}
}
const adapter={provider:'postgres',adapterName:'qa-local-only',
 async queryRaw(q){
 const res=await query(q)
 const types=res.fields.map(f=>({16:5,20:1,21:0,23:0,700:2,701:3,1700:4,114:11,3802:11,1114:10,1184:10,1009:71}[f.dataTypeID]??7))
 return ok({columnNames:res.fields.map(f=>f.name),columnTypes:types,rows:res.rows.map(row=>row.map((v,i)=>v==null?null:v instanceof Date?v.toISOString():types[i]===11?JSON.stringify(v):types[i]===1?String(v):v))})
 },
 async executeRaw(q){return ok((await query(q)).affectedRows)},
 async transactionContext(){return ok({...adapter,async startTransaction(){return ok({...adapter,options:{usePhantomQuery:false},async commit(){return ok()},async rollback(){return ok()}})}})}
}
const prisma=new PrismaClient({adapter})
module.exports={prisma,db,setup:async()=>{await db.exec(require('fs').readFileSync(process.env.QA_UPGRADE==='1'?'scripts/qa/dist/before.sql':'scripts/qa/dist/schema.sql','utf8'));if(process.env.QA_UPGRADE==='1')await db.exec(require('fs').readFileSync('prisma/subscription-preview.sql','utf8'))}}

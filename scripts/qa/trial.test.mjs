// 7-day ₹0 autopay trial: checkout, mandate approval, reminder, cancel,
// first charge, launch grace for existing agencies. Synthetic agencies on an
// in-memory database; Razorpay is a local fake. No network, no real charges.
import {it,expect,beforeAll,afterAll,vi} from 'vitest'
const fixture=vi.hoisted(()=>require(process.cwd()+'/scripts/qa/qa-adapter.cjs'))
const actor=vi.hoisted(()=>({agency:'tn',user:'u-tn'}))
const mail=vi.hoisted(()=>[])
const redirects=vi.hoisted(()=>[])
const request=vi.hoisted(()=>({host:'thetripos.com'}))
vi.mock('server-only',()=>({}))
vi.mock('@/lib/prisma',()=>({prisma:fixture.prisma}))
vi.mock('next/cache',()=>({revalidatePath:vi.fn()}))
vi.mock('next/navigation',()=>({redirect:url=>{redirects.push(url)}}))
vi.mock('next/headers',()=>({headers:async()=>new Headers({host:request.host})}))
vi.mock('@/lib/auth',()=>({auth:async()=>({user:{id:actor.user,activeAgencyId:actor.agency,activeAgencyRole:'OWNER'}}),signIn:vi.fn()}))
vi.mock('@/lib/notify',()=>({notifyAdmin:vi.fn()}))
vi.mock('@/lib/email',async original=>({...await original(),sendEmail:async args=>{mail.push(args);return {ok:true}}}))
import {getEffectivePlan,requireDelivery,withGeneration} from '@/server/services/subscription'
import {startCheckout,syncSubscription} from '@/server/services/agency-billing'
import {manageBilling} from '@/server/actions/agency-billing'
import {sendTrialReminders,sendBillingNotices} from '@/server/jobs/billing-reminders'
import {GET as cron} from '@/app/api/cron/billing/route'

const db=fixture.prisma
const DAY=86400000,HOUR=3600000
const sec=ms=>Math.floor(ms/1000)
const sub=agencyId=>db.subscription.findUniqueOrThrow({where:{agencyId}})
const change=(agencyId,data)=>db.subscription.update({where:{agencyId},data})
const month=()=>new Date(Date.now()+330*60000).toISOString().slice(0,7)

// Local Razorpay fake: plans, subscription create/fetch/cancel.
const plans={plan_one:149900,plan_two:499900}
const remotes={}
const created=[]
function razorpay(url,opts={}){
  const path=url.replace('https://api.razorpay.com/v1/','')
  const body=opts.body?JSON.parse(opts.body):null
  if(path.startsWith('plans/')){const id=path.slice(6);return {id,period:'monthly',interval:1,item:{currency:'INR',amount:plans[id]}}}
  if(path==='subscriptions'){
    created.push(body)
    const id='sub'+'_'+body.notes.agencyId+created.length
    remotes[id]={id,status:'created',plan_id:body.plan_id,quantity:1,paid_count:0,notes:body.notes,short_url:'https://rzp.io/rzp/'+id,start_at:body.start_at}
    return remotes[id]
  }
  const [,id,verb]=path.split('/')
  if(verb==='cancel'){remotes[id].status='cancelled';return remotes[id]}
  return remotes[id]
}
const pick=async(agency,action,consent=true)=>{
  Object.assign(actor,{agency,user:'u-'+agency})
  const form=new FormData();form.set('action',action);if(consent)form.set('consent','on')
  redirects.length=0
  await manageBilling(form)
  return redirects[0]
}
const remoteFor=async agencyId=>remotes[(await sub(agencyId)).providerSubId]

beforeAll(async()=>{
  await fixture.setup()
  for (const [k,v] of Object.entries({KEY_ID:'rzp_test_qa',KEY_SECRET:'fixture',WEBHOOK_SECRET:'fixture2',STARTER_PLAN_ID:'plan_one',PRO_PLAN_ID:'plan_two'})) vi.stubEnv('TRIPOS_RAZORPAY_'+k,v)
  vi.stubGlobal('fetch',vi.fn(async(url,opts)=>Response.json(razorpay(url,opts))))
  const now=Date.now()
  // tn: new signup (preview). tx: another new signup. lg: legacy dated trial.
  // lp: legacy trial that lapsed. lo: lapsed, with no owner left to email.
  const agencies={
    tn:{previewSignupAt:new Date(now),previewUsedAt:new Date(now)},
    tx:{previewSignupAt:new Date(now)},
    lg:{trialEndsAt:new Date(now+3*DAY)},
    lp:{trialEndsAt:new Date(now-5*DAY)},
    lo:{trialEndsAt:new Date(now-5*DAY)},
  }
  for (const [id,data] of Object.entries(agencies)) {
    await db.agency.create({data:{id,name:'Agency '+id.toUpperCase(),slug:id}})
    await db.subscription.create({data:{agencyId:id,trialEndsAt:null,...data}})
    if(id==='lo')continue
    await db.user.create({data:{id:'u-'+id,email:id+'@example.invalid'}})
    await db.membership.create({data:{agencyId:id,userId:'u-'+id,role:'OWNER'}})
  }
},60000)
afterAll(async()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();await db.$disconnect();await fixture.db.close()})

it('a plan pick needs the autopay consent',async()=>{
  expect(await pick('tn','STARTER',false)).toBe('/settings/billing?check=1')
  expect(created).toHaveLength(0)
})
it('new agency: picking a plan schedules the first charge 7 days out, ₹0 today',async()=>{
  // The owner returns to Billing, which opens Razorpay's checkout over the page.
  const url=await pick('tn','STARTER')
  expect(url).toBe('/settings/billing?pay=1')
  expect((await remoteFor('tn')).id).toMatch(/^sub_tn/)
  const body=created.at(-1)
  expect(Math.abs(body.start_at*1000-Date.now()-7*DAY)).toBeLessThan(60000)
  expect(body.expire_by).toBeLessThanOrEqual(body.start_at)
  const row=await sub('tn')
  // No plan is queued until Razorpay confirms the approved mandate.
  expect(row).toMatchObject({pendingPlan:null,trialEndsAt:null})
  expect((await getEffectivePlan('tn')).mandate).toBe(false)
  expect(row.upgradeOpenedAt).toBeTruthy()
  // Until the owner approves the mandate nothing unlocks.
  await syncSubscription(row.providerSubId)
  expect((await getEffectivePlan('tn')).locked).toBe(true)
  await expect(requireDelivery('tn')).rejects.toThrow()
})
it('an approved mandate opens the 7-day trial, and a replay changes nothing',async()=>{
  const remote=await remoteFor('tn')
  remote.status='authenticated'
  await syncSubscription(remote.id)
  const row=await sub('tn')
  expect(row.trialEndsAt.getTime()).toBe(remote.start_at*1000)
  const plan=await getEffectivePlan('tn')
  expect(plan).toMatchObject({trialActive:true,mandate:true,pendingPlan:'STARTER',locked:false,needsUpgrade:false,trialDaysLeft:7})
  await requireDelivery('tn')
  await syncSubscription(remote.id)
  expect((await sub('tn')).updatedAt.getTime()).toBe(row.updatedAt.getTime())
})
it('the trial includes up to 100 AI itineraries',async()=>{
  await change('tn',{generationMonth:month(),generationCount:99})
  expect(await withGeneration('tn',async()=>'ok')).toBe('ok')
  await expect(withGeneration('tn',async()=>'ok')).rejects.toThrow('Monthly')
  await change('tn',{generationCount:0})
})
it('the reminder goes once, about two days before the first charge',async()=>{
  const ends=(await sub('tn')).trialEndsAt.getTime()
  expect((await sendTrialReminders(new Date())).due).toBe(0)
  const at=new Date(ends-2*DAY)
  expect(await sendTrialReminders(at)).toEqual({due:1,sent:1})
  expect(mail.at(-1).to).toBe('tn@example.invalid')
  expect(mail.at(-1).text).toContain('₹1,499')
  expect(mail.at(-1).text).toMatch(/Cancel in Billing before/)
  expect((await sendTrialReminders(at)).due).toBe(0)
})
it('cancelling during the trial charges nothing and keeps access to the trial end',async()=>{
  const ends=(await sub('tn')).trialEndsAt.getTime()
  Object.assign(actor,{agency:'tn',user:'u-tn'})
  const form=new FormData();form.set('action','cancel');form.set('id',(await sub('tn')).providerSubId)
  redirects.length=0
  await manageBilling(form)
  expect(redirects[0]).toBe('/settings/billing?cancelled=1')
  const row=await sub('tn')
  expect(row).toMatchObject({providerSubId:null,pendingPlan:null,status:'TRIALING',plan:'TRIAL'})
  expect(row.trialEndsAt.getTime()).toBe(ends)
  expect(await getEffectivePlan('tn')).toMatchObject({trialActive:true,mandate:false,locked:false})
})
it('restarting autopay keeps the original trial end: no second trial',async()=>{
  const ends=(await sub('tn')).trialEndsAt.getTime()
  await pick('tn','PRO')
  expect(created.at(-1).start_at).toBe(sec(ends))
  expect(await getEffectivePlan('tn')).toMatchObject({mandate:false,trialActive:true,locked:false})
  const remote=await remoteFor('tn')
  remote.status='authenticated'
  await syncSubscription(remote.id)
  const row=await sub('tn')
  expect(row.trialEndsAt.getTime()).toBe(ends)
  expect(row.pendingPlan).toBe('PRO')
})
it('a mandate claiming a longer trial is refused',async()=>{
  // Razorpay declines in-page approvals from unregistered hosts (previews):
  // there the owner goes to Razorpay's hosted page.
  request.host='trip-os-git-x-tripos1.vercel.app'
  expect(await pick('tx','STARTER')).toMatch(/^https:\/\/rzp\.io\/rzp\/sub_tx/)
  request.host='thetripos.com'
  const remote=await remoteFor('tx')
  Object.assign(remote,{status:'authenticated',start_at:sec(Date.now()+30*DAY)})
  await expect(syncSubscription(remote.id)).rejects.toThrow('Unexpected trial length')
  expect((await getEffectivePlan('tx')).locked).toBe(true)
})
it('in-page checkout only on the registered apex domain',async()=>{
  const {popupCheckoutHost}=await import('@/server/services/agency-billing')
  expect(popupCheckoutHost('thetripos.com')).toBe(true)
  expect(popupCheckoutHost('TheTripOS.com:443')).toBe(true)
  expect(popupCheckoutHost('www.thetripos.com')).toBe(false)
  expect(popupCheckoutHost('trip-os-git-x-tripos1.vercel.app')).toBe(false)
  expect(popupCheckoutHost(null)).toBe(false)
})
it('day 7: access holds while the first charge lands, then the plan activates',async()=>{
  await change('tn',{trialEndsAt:new Date(Date.now()-HOUR)})
  expect((await getEffectivePlan('tn')).locked).toBe(false)
  await change('tn',{trialEndsAt:new Date(Date.now()-40*HOUR)})
  expect((await getEffectivePlan('tn')).locked).toBe(true)
  const remote=await remoteFor('tn')
  Object.assign(remote,{status:'active',paid_count:1,current_end:sec(Date.now()+30*DAY)})
  await syncSubscription(remote.id)
  const row=await sub('tn')
  expect(row).toMatchObject({plan:'PRO',status:'ACTIVE',pendingPlan:null,trialEndsAt:null})
  expect(row.firstPaidAt).toBeTruthy()
  await requireDelivery('tn')
})
it('a failed first charge locks the agency',async()=>{
  const remote=await remoteFor('tn')
  await change('tn',{currentPeriodEnd:new Date(1)})
  remote.status='halted'
  await syncSubscription(remote.id)
  expect((await sub('tn')).status).toBe('PAST_DUE')
  await expect(requireDelivery('tn')).rejects.toThrow()
})
it('a legacy trial keeps unlimited AI and can set up autopay for its own end date',async()=>{
  await change('lg',{generationMonth:month(),generationCount:500})
  expect(await withGeneration('lg',async()=>'ok')).toBe('ok')
  const ends=(await sub('lg')).trialEndsAt.getTime()
  await pick('lg','STARTER')
  expect(created.at(-1).start_at).toBe(sec(ends))
  // Opening checkout is not autopay: no trial banner, no charge reminder.
  expect(await getEffectivePlan('lg')).toMatchObject({mandate:false,pendingPlan:null,trialActive:true})
  const at=new Date(ends-2*DAY)
  mail.length=0
  expect((await sendTrialReminders(at)).due).toBe(0)
  const remote=await remoteFor('lg')
  remote.status='authenticated'
  await syncSubscription(remote.id)
  expect((await sub('lg')).trialEndsAt.getTime()).toBe(ends)
  expect(await getEffectivePlan('lg')).toMatchObject({mandate:true,pendingPlan:'STARTER'})
  expect(await sendTrialReminders(at)).toEqual({due:1,sent:1})
  expect(mail.at(-1).to).toBe('lg@example.invalid')
})
it('a lapsed agency gets no trial: autopay starts today',async()=>{
  await pick('lp','STARTER')
  expect(created.at(-1).start_at).toBeUndefined()
  const remote=await remoteFor('lp')
  remote.status='cancelled'
  await syncSubscription(remote.id)
  expect((await sub('lp')).providerSubId).toBeNull()
})
it('launch grace unlocks existing agencies only, until its date',async()=>{
  vi.stubEnv('BILLING_GRACE_UNTIL',new Date(Date.now()+7*DAY).toISOString())
  expect(await getEffectivePlan('lp')).toMatchObject({needsUpgrade:true,locked:false})
  expect((await getEffectivePlan('lp')).graceUntil).toBeInstanceOf(Date)
  await requireDelivery('lp')
  await change('tx',{providerSubId:null,pendingPlan:null})
  expect((await getEffectivePlan('tx')).locked).toBe(true)
  vi.stubEnv('BILLING_GRACE_UNTIL',new Date(Date.now()-HOUR).toISOString())
  await expect(requireDelivery('lp')).rejects.toThrow()
  vi.stubEnv('BILLING_GRACE_UNTIL','not a date')
  expect((await getEffectivePlan('lp')).graceUntil).toBeNull()
})
it('the launch notice goes once, only to agencies without autopay',async()=>{
  vi.stubEnv('BILLING_GRACE_UNTIL','')
  expect((await sendBillingNotices()).skipped).toBe('no grace window')
  vi.stubEnv('BILLING_GRACE_UNTIL',new Date(Date.now()+7*DAY).toISOString())
  mail.length=0
  // tx signed up under paid plans, then started and cancelled an autopay trial.
  await change('tx',{trialEndsAt:new Date(Date.now()+3*DAY)})
  const first=await sendBillingNotices()
  // lp (lapsed) and lo (no owner). lg has autopay now; tn is paid; tx is a new signup.
  expect(first).toEqual({due:2,sent:1})
  expect(mail.map(m=>m.to)).toEqual(['lp@example.invalid'])
  expect(mail[0].text).toContain('Nothing is deleted')
  expect((await sub('lo')).billingNoticeAt).toBeNull()
  expect((await sendBillingNotices()).due).toBe(1)
})
it('the billing cron needs its secret',async()=>{
  vi.stubEnv('CRON_SECRET','qa-cron')
  expect((await cron(new Request('https://example.invalid/api/cron/billing'))).status).toBe(401)
  const ok=await cron(new Request('https://example.invalid/api/cron/billing',{headers:{authorization:'Bearer qa-cron'}}))
  expect(ok.status).toBe(200)
  expect((await ok.json()).ok).toBe(true)
})

import {it,expect,beforeAll,afterAll,vi} from 'vitest'
import {renderProposalPdf} from '@/server/services/proposal-pdf-render'
import {sendManualText} from '@/server/services/whatsapp'
import {recordPaymentLinkPaid} from '@/server/services/payment-links'
import {getAnalytics,parseRange} from '@/server/services/analytics'
const fixture=vi.hoisted(()=>require(process.cwd()+'/scripts/qa/qa-adapter.cjs'))
vi.mock('server-only',()=>({}))
vi.mock('@/lib/prisma',()=>({prisma:fixture.prisma}))
vi.mock('next/cache',()=>({revalidatePath:vi.fn()}))
vi.mock('next/navigation',()=>({redirect:vi.fn()}))
vi.mock('@/lib/auth',()=>({auth:async()=>({user:{id:'test-user',activeAgencyId:'qa',activeAgencyRole:'OWNER'}}),signIn:vi.fn()}))
vi.mock('@/lib/notify',()=>({notifyAdmin:vi.fn()}))
vi.mock('@/lib/email',()=>({}))
import {signupAction} from '@/server/actions/auth'
import {can as serverCan} from '@/lib/session'
import {can as clientCan} from '@/lib/can-client'
import {cancelBookingAction} from '@/server/actions/bookings'
import {dueContacts} from '@/lib/due-contacts'
vi.mock('@/lib/ai',async original=>({...await original(),generateItineraryAI:async()=>({title:'Fixture',summary:'QA',days:[{day:1,title:'Visit',summary:'Test',activities:['fake']}]})}))
import {createLeadAction} from '@/server/actions/contacts'
import {createTripAction} from '@/server/actions/trips'
import {saveQuoteAction,acceptQuoteAction,duplicateQuoteAction} from '@/server/actions/quotes'
import {recordPaymentAction,deletePaymentAction} from '@/server/actions/payments'
import {getTripOperations} from '@/server/services/operations'
import {createOrRefreshDraftInvoice,issueInvoice,cancelInvoice} from '@/server/services/invoices'
import {getEffectivePlan} from '@/server/services/subscription'
import {getProposalSnapshotByQuoteId} from '@/server/services/proposal-pdf'
const db=fixture.prisma
let contactId,tripId,quoteId,bookingId,invoiceId
beforeAll(async()=>{
 await fixture.setup()
 await db.user.create({data:{id:'test-user',email:'nobody@example.invalid'}})
 await db.agency.create({data:{id:'qa',name:'Demo',slug:'qa'}})
 await db.subscription.create({data:{agencyId:'qa',trialEndsAt:new Date(Date.now()+86400000)}})
 await db.agencySettings.create({data:{agencyId:'qa',legalName:'Demo',stateCode:'08'}})
},60000)
afterAll(async()=>{await db.$disconnect();await fixture.db.close()})
it('lead and guided itinerary',async()=>{
 contactId=(await createLeadAction({name:'QA Contact',adults:2,source:'MANUAL'})).id
 await createTripAction({contactId,destination:'Jodhpur',days:1,travelers:2,travelType:'Family',dayPlans:[{city:'Jodhpur',activities:['Fort']}]})
 tripId=(await db.trip.findFirstOrThrow({where:{contactId}})).id
 const day=(await db.itinerary.findFirstOrThrow({where:{tripId}})).content.days[0]
 expect(day.city).toBe('Jodhpur');expect(day.activities).toEqual(['Fort'])
})
it('quote pricing and repeated acceptance',async()=>{
 const items=['Hotel','Transport','Activities'].map((category,i)=>({category,label:category,id:String(i),cost:[25000,20000,5000][i]}))
 quoteId=(await saveQuoteAction({tripId,quoteId:null,items,markupPct:25,discountPct:10,internalNotes:'PRIVATE-QA'})).quoteId
 await acceptQuoteAction(quoteId)
 await acceptQuoteAction(quoteId)
 const rows=await db.booking.findMany({where:{tripId}})
 expect(rows).toHaveLength(1);bookingId=rows[0].id;expect(rows[0].totalAmount).toBe(56250)
 expect((await db.contact.findUniqueOrThrow({where:{id:contactId}})).status).toBe('WON')
})
it('operations after creating another draft',async()=>{
 await duplicateQuoteAction(quoteId)
 const ops=await getTripOperations(tripId)
 expect(ops.stats).toMatchObject({totalCost:50000,totalSelling:56250,grossProfit:6250,totalAssignments:3})
})
it('proposal snapshot omits private notes',async()=>{
 const snap=await getProposalSnapshotByQuoteId(quoteId,'qa')
 expect(snap).toBeTruthy();expect(JSON.stringify(snap)).not.toContain('PRIVATE-QA')
})
it('advance, final and reversal',async()=>{
 const first=await recordPaymentAction({bookingId,type:'ADVANCE',amount:30000,reference:'qa-1'})
 expect(first.paidAmount).toBe(30000)
 const second=await recordPaymentAction({bookingId,type:'FINAL',amount:26250,reference:'qa-2'})
 expect(second.paidAmount).toBe(56250)
 await deletePaymentAction(second.paymentId)
 expect((await db.booking.findUniqueOrThrow({where:{id:bookingId}})).paidAmount).toBe(30000)
})
it('replaying the same reference does not add revenue',async()=>{
 const again=await recordPaymentAction({bookingId,type:'ADVANCE',amount:30000,reference:'qa-1'})
 expect(again.paidAmount).toBe(30000)
})
it('draft invoice matches booking and refreshes in place',async()=>{
 const args={bookingId,placeOfSupplyStateCode:'27'}
 const draft=await createOrRefreshDraftInvoice(args);invoiceId=draft.id
 expect((await createOrRefreshDraftInvoice(args)).id).toBe(invoiceId)
 expect(draft.subtotal).toBe(56250);expect(draft.grandTotal).toBe(59063)
})
it('issue once then cancel',async()=>{
 const doc=await issueInvoice(invoiceId)
 expect(doc.invoiceNumber).toBeTruthy()
 await expect(issueInvoice(invoiceId)).rejects.toThrow()
 expect((await cancelInvoice(invoiceId,'QA fixture')).status).toBe('CANCELLED')
})
it('trial, expiry and Pro',async()=>{
 expect((await getEffectivePlan('qa')).trialActive).toBe(true)
 await db.subscription.update({where:{agencyId:'qa'},data:{trialEndsAt:new Date(0)}})
 expect((await getEffectivePlan('qa')).needsUpgrade).toBe(true)
 await db.subscription.update({where:{agencyId:'qa'},data:{plan:'PRO',status:'ACTIVE'}})
 expect((await getEffectivePlan('qa')).seats).toBe(15)
})

it('renders proposal PDF',async()=>{
 const doc=await renderProposalPdf(quoteId,'qa')
 expect(doc.buffer.subarray(0,5).toString()).toBe('%PDF-')
 require('fs').writeFileSync('scripts/qa/dist/proposal.pdf',doc.buffer)
})
it('payment link event replay',async()=>{
 await db.paymentLink.create({data:{agencyId:'qa',bookingId,amount:100,providerLinkId:'local-link'}})
 const event={providerLinkId:'local-link',providerPaymentId:'local-receipt'}
 expect(await recordPaymentLinkPaid(event)).toBe('recorded')
 expect(await recordPaymentLinkPaid(event)).toBe('duplicate')
 expect(await db.payment.count({where:{reference:'local-receipt'}})).toBe(1)
})
it('invalid WhatsApp number is not logged as sent',async()=>{
 const res=await sendManualText({agencyId:'qa',toPhone:'invalid',message:'synthetic',link:{contactId}})
 expect(res.status).toBe('FAILED')
 expect(await db.activity.count({where:{contactId,title:'WhatsApp message sent'}})).toBe(0)
})
it('reports load',async()=>{
 const stats=await getAnalytics('qa',parseRange(undefined))

 expect(stats.revenue).toMatchObject({booked:56250,collected:30100,outstanding:26150,grossProfit:6250})
})

it('conflicting reference is rejected',async()=>{
 await expect(recordPaymentAction({bookingId,type:'ADVANCE',amount:25,reference:' qa-1 '})).rejects.toThrow(/reference/)
 expect((await db.booking.findUniqueOrThrow({where:{id:bookingId}})).paidAmount).toBe(30100)
})
it('unreferenced payments stay separate',async()=>{
 for(let n=0;n<2;n++)await recordPaymentAction({bookingId,type:'PARTIAL',amount:50})
 expect((await db.booking.findUniqueOrThrow({where:{id:bookingId}})).paidAmount).toBe(30200)
})

it('two agencies can issue their first invoice with the default prefix',async()=>{
 if(process.env.QA_UPGRADE==='1'){
   await fixture.db.exec(require('fs').readFileSync('scripts/qa/agency-invoice-numbers.sql','utf8'))
   expect((await db.invoice.findUniqueOrThrow({where:{id:invoiceId}})).status).toBe('CANCELLED')
 }
 await db.agency.create({data:{id:'qa2',name:'Second',slug:'qa2'}})
 await db.agencySettings.create({data:{agencyId:'qa2',legalName:'Demo2',stateCode:'08'}})
 const trip=await db.trip.create({data:{agencyId:'qa2',destination:'Jaipur',days:2,travelers:2}})
 const q=await db.quote.create({data:{tripId:trip.id,version:1,sellingPrice:1000}})
 const b=await db.booking.create({data:{tripId:trip.id,quoteId:q.id,totalAmount:1000}})
 const draft=await createOrRefreshDraftInvoice({bookingId:b.id,placeOfSupplyStateCode:'08'})
 expect(draft.cgstAmount).toBe(25);expect(draft.sgstAmount).toBe(25)
 const issued=await issueInvoice(draft.id)
 expect(issued.invoiceSequence).toBe(1)
})
it('owner signup creates a preview and rejects repeat registration',async()=>{
 const data={name:'Fixture',agencyName:'QA Third',phone:'0000000000',email:'trial@example.invalid',password:'fake-fixture-only'}
 expect((await signupAction(data)).ok).toBe(true)
 expect((await signupAction(data)).ok).toBe(false)
 const user=await db.user.findUniqueOrThrow({where:{email:data.email}})
 const membership=await db.membership.findFirstOrThrow({where:{userId:user.id}})
 expect(membership.role).toBe('OWNER')
 expect(await getEffectivePlan(membership.agencyId)).toMatchObject({trialActive:false,needsUpgrade:true,trialEndsAt:null,seats:1})
})
it('due reminders include open contacts only and exclude future reminders',async()=>{
 const now=new Date()
 for(const [status,date] of [['WON',now],['LOST',now],['NEW',now],['CONTACTED',new Date(Date.now()+172800000)]])
 await db.contact.create({data:{name:'Test Reminder',agencyId:'qa',status,nextFollowUpAt:date}})
 expect(await db.contact.count({where:dueContacts('qa',now)})).toBe(1)
})
it('cancellation blocks fresh receipts',async()=>{
 await cancelBookingAction(bookingId)
 await expect(recordPaymentAction({bookingId,amount:75,type:'PARTIAL'})).rejects.toThrow(/cancelled/)
})
it('client and server permissions agree for core actions',()=>{
 for(const role of ['OWNER','STAFF','VIEWER'])for(const action of ['payment:create','invoice:issue','invoice:cancel','team:remove','trip:read','booking:cancel','whatsapp:send'])
 expect(serverCan(role,action)).toBe(clientCan(role,action))
})

import {withGeneration,requireDelivery} from '@/server/services/subscription'
import {generateShareTokenAction} from '@/server/actions/quotes'
import {startCheckout,syncSubscription} from '@/server/services/agency-billing'
import {POST} from '@/app/api/webhooks/subscriptions/route'
import {createHmac} from 'node:crypto'
const where={agencyId:'qa'}
const change=data=>db.subscription.update({where,data})
const current=()=>db.subscription.findUniqueOrThrow({where})
it('preview returns failed credits and accepts exactly one concurrent request',async()=>{
 await change({plan:'TRIAL',status:'TRIALING',trialEndsAt:null})
 await expect(withGeneration('qa',async()=>{throw Error('offline')})).rejects.toThrow('offline')
 const results=await Promise.allSettled([1,2].map(()=>withGeneration('qa',async()=>42)))
 expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1)
 expect((await current()).previewUsedAt).toBeTruthy()
 await expect(createTripAction({destination:'Delhi',travelers:2,days:1,travelType:'Family'})).rejects.toThrow('free itinerary')
})
it('preview refuses sharing and operator PDF even with a known quote',async()=>{
 await expect(generateShareTokenAction(quoteId)).rejects.toThrow('Billing')
 const {GET}=await import('@/app/api/proposals/[quoteId]/pdf/route')
 expect((await GET(null,{params:{quoteId}})).status).toBe(402)
})
it('legacy trial expires without a bonus preview',async()=>{
 await change({trialEndsAt:new Date(1),previewUsedAt:null})
 await expect(withGeneration('qa',async()=>true)).rejects.toThrow('Choose')
 await expect(requireDelivery('qa')).rejects.toThrow()
 await change({trialEndsAt:null})
})
const remote={id:'sub_qa',status:'created',quantity:1,paid_count:0,plan_id:'plan_one',notes:{agencyId:'qa'},short_url:'https://rzp.io/rzp/test'}
const plan={id:'plan_one',period:'monthly',interval:1,item:{currency:'INR',amount:149900}}
const requests=[]
it('wrong price blocks checkout, double-click creates one mandate only',async()=>{
 for (const [k,v] of Object.entries({KEY_ID:'rzp_test_qa',KEY_SECRET:'fixture',WEBHOOK_SECRET:'fixture2',STARTER_PLAN_ID:'plan_one',PRO_PLAN_ID:'plan_two'})) vi.stubEnv('TRIPOS_RAZORPAY_'+k,v)
 vi.stubGlobal('fetch',vi.fn(async(url,opts)=>{
  requests.push([url,opts.body])
  if(url.endsWith('/subscriptions'))remote.start_at=JSON.parse(opts.body).start_at
  return Response.json(url.includes('/plans/')?plan:remote)
 }))
 plan.item.amount=999900
 await expect(startCheckout('qa','STARTER')).rejects.toThrow('mismatch')
 plan.item.amount=149900
 const results=await Promise.allSettled([1,2].map(()=>startCheckout('qa','STARTER')))
 expect(results.filter(r=>r.value===remote.short_url)).toHaveLength(1)
 expect(requests.filter(([u])=>u.endsWith('/subscriptions'))).toHaveLength(1)
 expect((await current()).providerSubId).toBe(remote.id)
 const sent=JSON.parse(requests.find(([u])=>u.endsWith('/subscriptions'))[1])
 expect(Math.abs(sent.start_at*1000-Date.now()-7*86400000)).toBeLessThan(60000)
 expect(sent.expire_by).toBeLessThanOrEqual(sent.start_at)
 await syncSubscription(remote.id)
 await expect(requireDelivery('qa')).rejects.toThrow()
})
const hook=async(valid=true)=>{
 const body=JSON.stringify({event:'subscription.charged',payload:{subscription:{entity:{id:remote.id}}}})
 const signature=createHmac('sha256',valid?'fixture2':'wrong').update(body).digest('hex')
 return POST(new Request('https://example.invalid/',{method:'POST',body,headers:{'x-razorpay-signature':signature}}))
}
it('unsigned, wrong agency and authorized-only callbacks never activate',async()=>{
 expect((await hook(false)).status).toBe(401)
 remote.notes.agencyId='other'
 expect((await hook()).status).toBe(503)
 remote.notes.agencyId='qa'
 remote.status='authenticated'
 delete remote.start_at
 expect((await hook()).status).toBe(204)
 await expect(requireDelivery('qa')).rejects.toThrow()
 remote.start_at=Math.floor(Date.now()/1000)-60
 expect((await hook()).status).toBe(204)
 await expect(requireDelivery('qa')).rejects.toThrow()
})
it('verified paid period unlocks and replay does not extend access',async()=>{
 Object.assign(remote,{status:'active',current_end:Math.floor(Date.now()/1000)+86400,paid_count:1})
 // Razorpay sends authenticated, activated and charged together: none may fail.
 expect((await Promise.all([hook(),hook(),hook()])).map(r=>r.status)).toEqual([204,204,204])
 const settled=(await current()).updatedAt
 expect((await hook()).status).toBe(204)
 expect((await current()).updatedAt).toEqual(settled)
 expect((await current()).currentPeriodEnd.getTime()).toBe(remote.current_end*1000)
 await requireDelivery('qa')
})
it('Starter caps 100 generations per calendar month',async()=>{
 await withGeneration('qa',async()=>true)
 await change({generationCount:99})
 await withGeneration('qa',async()=>true)
 await expect(withGeneration('qa',async()=>true)).rejects.toThrow('Monthly')
})
it('pending renewal past expiry blocks access, recovery restores it',async()=>{
 await change({currentPeriodEnd:new Date(1)})
 await expect(requireDelivery('qa')).rejects.toThrow()
 remote.status='pending'
 await hook()
 expect((await current()).status).toBe('PAST_DUE')
 remote.status='active'
 await hook()
 await requireDelivery('qa')
})
it('cancellation preserves paid days and ends on schedule',async()=>{
 await syncSubscription(remote.id,'cancel')
 expect((await current()).cancelAtPeriodEnd).toBe(true)
 remote.status='cancelled'
 await hook()
 await requireDelivery('qa')
 await change({currentPeriodEnd:new Date(1)})
 await expect(requireDelivery('qa')).rejects.toThrow()
 vi.unstubAllGlobals()
 vi.unstubAllEnvs()
})

it('detailed brief and wizard share a single credit, even after deletion',async()=>{
 const {createTripFromBriefAction,deleteTripAction}=await import('@/server/actions/trips')
 await change({plan:'TRIAL',status:'TRIALING',trialEndsAt:null,previewUsedAt:null,cancelAtPeriodEnd:false})
 await createTripAction({destination:'Udaipur',travelers:2,days:1,travelType:'Family'})
 const created=await db.trip.findFirstOrThrow({where:{agencyId:'qa',destination:'Udaipur'}})
 await deleteTripAction(created.id)
 await expect(createTripFromBriefAction({brief:'Udaipur trip with two nights and a lake cruise'})).rejects.toThrow('free itinerary')
})
it('billing control requires an active owner membership, even for an owner session',async()=>{
 const {manageBilling}=await import('@/server/actions/agency-billing')
 await db.membership.deleteMany({where:{agencyId:'qa',userId:'test-user'}})
 await expect(manageBilling(new FormData())).rejects.toThrow('owner')
})
it('unconfigured merchant cannot start checkout',async()=>{
 const {billingReady}=await import('@/server/services/agency-billing')
 vi.stubEnv('TRIPOS_RAZORPAY_KEY_ID','')
 expect(billingReady()).toBe(false)
 await expect(startCheckout('qa','PRO')).rejects.toThrow('unavailable')
 vi.unstubAllEnvs()
})

import {TRIP_STYLES,buildProposalAgency,buildProposalBranding} from '@/lib/proposal-branding'
import {setTripStyle, openPlans} from '@/server/actions/trips'
import {getConversionStats,getPlatformStats} from '@/server/services/platform'
it('every saved proposal style reaches the PDF snapshot and web palette',async()=>{
 for (const style of TRIP_STYLES) {
   await setTripStyle(tripId,style.id)
   const snap=await getProposalSnapshotByQuoteId(quoteId,'qa')
   expect(snap.branding.surface).toBe(style.surfaceColor)
   expect(snap.branding.accent).toBe(buildProposalBranding(null,style.id).accentColor)
   expect(snap.branding.theme).toBe(style.theme)
 }
 expect((await renderProposalPdf(quoteId,'qa')).buffer.byteLength).toBeGreaterThan(1000)
 await setTripStyle(tripId,null)
 expect((await db.trip.findUniqueOrThrow({where:{id:tripId}})).proposalStyle).toBeNull()
 expect(buildProposalAgency(null,'Sunrise Tours').name).toBe('Sunrise Tours')
})
it('style changes reject invalid choices and foreign trips',async()=>{
 await expect(setTripStyle(tripId,'unknown')).rejects.toThrow('Unknown')
 const other=await db.trip.findFirstOrThrow({where:{agencyId:'qa2'}})
 await expect(setTripStyle(other.id,'family')).rejects.toThrow('unavailable')
})
it('owner funnel counts each agency once and excludes manual revenue',async()=>{
 const now=new Date()
 await change({previewSignupAt:now,previewReadyAt:now,firstPaidAt:null,checkoutStartedAt:new Date(+now-25*3600000)})
 await openPlans()
 await openPlans()
 const stats=await getConversionStats(new Date())
 expect(stats.upgradeOpenedAt).toBe(1)
 expect(stats.stalled).toBe(1)
 await change({plan:'PRO',status:'ACTIVE',providerSubId:null,cancelAtPeriodEnd:false,currentPeriodEnd:new Date(+now+86400000)})
 expect((await getPlatformStats()).mrr).toBe(0)
 await change({providerSubId:'sub_fixture',firstPaidAt:now})
 expect((await getPlatformStats()).mrr).toBe(4999)
 expect((await getConversionStats()).stalled).toBe(0)
 await change({cancelAtPeriodEnd:true})
 expect((await getPlatformStats()).mrr).toBe(0)
})

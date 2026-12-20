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
vi.mock('@/lib/auth',()=>({auth:async()=>({user:{id:'test-user',activeAgencyId:actor.agency,activeAgencyRole:actor.role}}),signIn:vi.fn()}))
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
import {createHmac} from 'node:crypto'
import {POST} from '@/app/api/webhooks/razorpay/route'
import {processWebhookPayload} from '@/lib/whatsapp/webhook'
import {removeMemberAction} from '@/server/actions/team'
const actor=vi.hoisted(()=>({role:'OWNER',agency:'qa'}))
const pay=()=>recordPaymentAction({bookingId,type:'PARTIAL',amount:90,reference:'team-test'})
const mock=vi.fn()
vi.stubGlobal('fetch',mock)
vi.stubEnv('RAZORPAY_WEBHOOK_SECRET','fixture-only')
it('viewer cannot collect or cancel',async()=>{
 actor.role='VIEWER'
 await expect(pay()).rejects.toThrow(/does not allow/)
 await expect(cancelBookingAction(bookingId)).rejects.toThrow(/does not allow/)
 expect(await db.payment.count()).toBe(0)
})
it('staff can record but cannot remove team members',async()=>{
 actor.role='STAFF'
 await expect(removeMemberAction('fixture')).rejects.toThrow(/does not allow/)
 expect((await pay()).paidAmount).toBe(90)
})
it('different agency cannot post a receipt to this booking',async()=>{
 actor.role='OWNER';actor.agency='other'
 try{await expect(pay()).rejects.toThrow(/not found/)}finally{actor.agency='qa'}
})
const send=phone=>sendManualText({agencyId:'qa',toPhone:phone,message:'fixture only',link:{contactId}})
it('missing provider configuration does not claim success',async()=>{
 vi.stubEnv('WHATSAPP_ACCESS_TOKEN','')
 expect((await send('+12025550111')).status).toBe('FAILED')
 expect(mock).not.toHaveBeenCalled()
})
it('Meta rejection is logged without a success activity',async()=>{
 vi.stubEnv('WHATSAPP_ACCESS_TOKEN','fixture');vi.stubEnv('WHATSAPP_PHONE_NUMBER_ID','fixture')
 mock.mockImplementation(async()=>Response.json({error:{message:'fixture error',code:100}},{status:400}))
 expect((await send('+12025550112')).status).toBe('FAILED')
 expect(mock).toHaveBeenCalled()
 expect(await db.activity.count({where:{title:'WhatsApp message sent'}})).toBe(0)
})
it('WhatsApp accepted then delivered then read with late delivery event',async()=>{
 mock.mockImplementation(async()=>Response.json({messages:[{id:'wamid.fixture'}]}))
 const res=await send('+12025550113')
 expect(res.status).toBe('SENT')
 for(const status of ['delivered','read','delivered']){
 await processWebhookPayload({entry:[{changes:[{value:{statuses:[{id:'wamid.fixture',timestamp:'1797590000',status}]}}]}]},'qa')
 }
 const row=await db.whatsappMessage.findUniqueOrThrow({where:{id:res.messageId}})
 expect(row.status).toBe('READ');expect(row.deliveredAt).toBeTruthy();expect(row.readAt).toBeTruthy()
 expect(await db.activity.count({where:{title:'WhatsApp message sent'}})).toBe(1)
})
const event=async(event='payment_link.paid',id='plink_qa')=>{
 const body=JSON.stringify({event,payload:{payment_link:{entity:{id}},payment:{entity:{id:'pay_'+id}}}})
 const sig=createHmac('sha256','fixture-only').update(body).digest('hex')
 const r=await POST(new Request('https://example.invalid',{method:'POST',body,headers:{'x-razorpay-signature':sig}}))
 return r.json()
}
const link=id=>db.paymentLink.create({data:{agencyId:'qa',bookingId,amount:100,providerLinkId:id}})
it('signed Razorpay callback posts once on sequential retries',async()=>{
 await link('plink_qa')
 expect((await event()).result).toBe('recorded')
 expect((await event()).result).toBe('duplicate')
 expect((await db.booking.findUniqueOrThrow({where:{id:bookingId}})).paidAmount).toBe(190)
})
it('late expiry preserves paid state',async()=>{
 await event('payment_link.expired')
 expect((await db.paymentLink.findUniqueOrThrow({where:{providerLinkId:'plink_qa'}})).status).toBe('PAID')
})
it('refund event coverage probe',async()=>{
 expect((await event('refund.processed')).ignored).toBe('refund.processed')
})
it('simultaneous provider notifications post one receipt',async()=>{
 await link('parallel')
 const results=await Promise.all([event('payment_link.paid','parallel'),event('payment_link.paid','parallel')])
 expect(results.map(r=>r.result).sort()).toEqual(['duplicate','recorded']);expect((await db.booking.findUniqueOrThrow({where:{id:bookingId}})).paidAmount).toBe(290)
 expect(await db.payment.count({where:{reference:'pay_parallel'}})).toBe(1)
})
import {logCallAction,logWhatsAppAction} from '@/server/actions/activities'
it.each([logCallAction,logWhatsAppAction])('checks actor permissions on activity logging %s',async log=>{
 const original=await db.activity.count({where:{contactId}})
 actor.role='VIEWER'
 await expect(log({contactId})).rejects.toThrow(/does not allow/)
 expect(await db.activity.count({where:{contactId}})).toBe(original)
 actor.role='STAFF'
 expect((await log({contactId})).ok).toBe(true)
 expect(await db.activity.count({where:{contactId}})).toBe(original+1)
 actor.role='OWNER'
})

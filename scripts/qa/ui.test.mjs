// @vitest-environment jsdom
import {expect,it,vi} from 'vitest'
import React,{act} from 'react'
import {createRoot} from 'react-dom/client'
import {NewTripTabs} from '@/components/new-trip-tabs'
import {SignupForm} from '@/components/auth/signup-form'
import {signupAction} from '@/server/actions/auth'
vi.mock('@/server/actions/trips',()=>({}))
vi.mock('@/server/actions/auth',()=>({signupAction:vi.fn()}))
globalThis.IS_REACT_ACT_ENVIRONMENT=true
const render=async Component=>{
 const el=document.createElement('div');document.body.append(el)
 const root=createRoot(el);await act(async()=>root.render(React.createElement(Component)))
 return el
}
it('empty signup stays on form',async()=>{
 const el=await render(SignupForm)
 const form=el.querySelector('form')
 expect(form.checkValidity()).toBe(false)
 await act(async()=>el.querySelector('button[type=submit]').click())
 expect(signupAction).not.toHaveBeenCalled()
 expect(el.querySelectorAll('input:required')).toHaveLength(5)
})
it('preserves country and detailed brief on tab changes',async()=>{
 const el=await render(NewTripTabs)
 const tabs=el.querySelectorAll('[role=tab]')
 const toggle=async i=>act(async()=>tabs[i].dispatchEvent(new MouseEvent('mousedown',{button:0,bubbles:true})))
 const fill=async (e,v)=>act(async()=>{
 Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,v)
 e.dispatchEvent(new Event('input',{bubbles:true}))
 })
 await fill(el.querySelector('input'),'India')
 await toggle(1);expect(tabs[1].getAttribute('aria-selected')).toBe('true')
 await fill(el.querySelector('textarea'),'Two days in Jaipur')
 await toggle(0);expect(el.querySelector('input').value).toBe('India')
 await toggle(1);expect(el.querySelector('textarea').value).toBe('Two days in Jaipur')
})
import {ProposalLesson} from '@/components/proposal-lesson'
import {rememberBrief,takeBrief} from '@/lib/preview-brief'
import {TripBriefForm} from '@/components/trip-brief-form'
it('walkthrough changes price and style and never submits a real enquiry',async()=>{
 const el=await render(ProposalLesson)
 const click=async txt=>act(async()=>[...el.querySelectorAll('button')].find(b=>b.textContent.endsWith(txt)).click())
 await click('Design')
 await click('Adventure')
 expect(el.querySelector('[aria-pressed=true]').textContent).toBe('Adventure')
 await click('Price')
 expect(el.textContent).toContain('₹69,000')
 await act(async()=>{
  const input=el.querySelector('input')
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'10000')
  input.dispatchEvent(new Event('input',{bubbles:true}))
 })
 expect(el.textContent).toContain('₹11,500')
 await click('Share')
 expect(el.querySelector('a').getAttribute('href')).toBe('/signup')
 expect(el.querySelector('form')).toBeNull()
})
it('single use draft handoff restores text only on preview onboarding',async()=>{
 const draft='Four nights in Jodhpur, two travellers'
 rememberBrief(draft)
 const el=await render(()=>React.createElement(TripBriefForm,{preview:true}))
 expect(el.querySelector('textarea').value).toBe(draft)
 expect(takeBrief()).toBe('')
 expect(el.textContent).toContain('Your first itinerary is free')
})
it('stale enquiry expires without entering the first trip',()=>{
 vi.useFakeTimers()
 try {
  rememberBrief('A private enquiry')
  vi.advanceTimersByTime(31*60000)
  expect(takeBrief()).toBe('')
 } finally {vi.useRealTimers()}
})

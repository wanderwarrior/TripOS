// The public home page, in the order an agent decides:
//  1 the promise and the free first step (hero)
//  2 what they get, in plain words       3 their day, in their words
//  4 before and after, by job            5 try it on a sample enquiry
//  6 supplier PDF → their quotation      7 what they keep (profit)
//  8 three packages, both sides          9 the rest of the agency
// 10 price and trial                    11 questions, proof, comparison
// 12 the close, plus a sticky button on phones.
// The copy is written for agents who read English as a second language:
// short sentences, everyday words, "quotation" throughout.
// Product pictures are real tripOS screens or the real proposal renderer,
// always with sample data and labelled so.

import { Suspense } from "react";
import { HomeHero } from "@/components/marketing/home/home-hero";
import { WhatYouGet } from "@/components/marketing/home/what-you-get";
import { DayProblems } from "@/components/marketing/home/day-problems";
import { BeforeAfter } from "@/components/marketing/home/before-after";
import { TryDemo } from "@/components/marketing/home/try-demo";
import { QuoteFlip } from "@/components/marketing/home/quote-flip";
import { ProfitCalculator } from "@/components/marketing/home/profit-calculator";
import { PackageCompare } from "@/components/marketing/home/package-compare";
import { AgencySuite } from "@/components/marketing/home/agency-suite";
import { PricingPlans } from "@/components/marketing/home/pricing-plans";
import { Objections } from "@/components/marketing/home/objections";
import { FinalCta } from "@/components/marketing/home/final-cta";
import { MobileCta } from "@/components/marketing/home/mobile-cta";

export function Landing({ isAuthed = false }: { isAuthed?: boolean }) {
  return (
    // tc-home: AA-contrast shades of muted and gold-deep for small text (globals.css).
    <div className="tc-home">
      <HomeHero isAuthed={isAuthed} />
      {/* Each section below the hero is its own Suspense boundary. Nothing here
          suspends (the HTML is complete), but React then hydrates the sections
          as separate, interruptible tasks instead of one long one. */}
      <Suspense><WhatYouGet /></Suspense>
      <Suspense><DayProblems /></Suspense>
      <Suspense><BeforeAfter /></Suspense>
      <Suspense><TryDemo isAuthed={isAuthed} /></Suspense>
      <Suspense><QuoteFlip /></Suspense>
      <Suspense><ProfitCalculator isAuthed={isAuthed} /></Suspense>
      <Suspense><PackageCompare /></Suspense>
      <Suspense><AgencySuite /></Suspense>
      <Suspense><PricingPlans isAuthed={isAuthed} /></Suspense>
      <Suspense><Objections /></Suspense>
      <Suspense><FinalCta isAuthed={isAuthed} /></Suspense>
      {!isAuthed && <MobileCta />}
    </div>
  );
}

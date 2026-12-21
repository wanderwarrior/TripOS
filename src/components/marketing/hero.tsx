"use client";

import { useState } from "react";
import Link from "next/link";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ArrowRight, Play, Sparkles, X } from "lucide-react";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { parseYouTubeId } from "@/lib/video";
import { HeroTripGenerator } from "@/components/marketing/hero-trip-generator";
import { HeroStage } from "@/components/marketing/home/hero-stage";
import { track } from "@/lib/track";

const EASE = [0.22, 1, 0.36, 1] as const;

export function Hero({
  isAuthed = false,
  videoUrl,
  posterUrl,
  headline = "control",
  cta = "trial",
}: {
  isAuthed?: boolean;
  videoUrl?: string | null;
  posterUrl?: string | null;
  /** A/B variants (see lib/experiments.ts); control when the test is off. */
  headline?: string;
  cta?: string;
}) {
  const reduce = useReducedMotion();
  const [tour, setTour] = useState(false);
  // The tour button only appears when the owner console has a video set.
  const video = videoUrl?.trim() || null;

  const container: Variants = {
    hidden: {},
    show: { transition: { staggerChildren: 0.08, delayChildren: 0.05 } },
  };
  const item: Variants = {
    hidden: reduce ? { opacity: 0 } : { opacity: 0, y: 16 },
    show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE } },
  };

  return (
    <section className="relative isolate overflow-hidden bg-[#080f17] pb-20 pt-28 text-white md:pb-28 md:pt-32">
      <div aria-hidden className="marketing-hero-aurora absolute inset-0 -z-20" />
      <div aria-hidden className="marketing-hero-grid absolute inset-0 -z-10" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-b from-transparent to-[#080f17]" />

      <motion.div variants={container} initial="hidden" animate="show" className="mx-auto max-w-5xl px-5 text-center md:px-10">
        <motion.span
          variants={item}
          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] py-1 pl-1 pr-4 text-[12px] text-white/85 backdrop-blur-sm"
        >
          <span className="rounded-full bg-[#e3c98f] px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#1a1205]">New</span>
          8 proposal designs, web and PDF
        </motion.span>

        <motion.h1
          variants={item}
          className="mt-6 text-balance font-display text-[2.6rem] leading-[1.04] tracking-tight sm:text-6xl md:text-[4.4rem]"
        >
          {headline === "supplier" ? "Your supplier\u2019s quote in," : "Turn a WhatsApp enquiry into"}{" "}
          <span className="bg-gradient-to-r from-[#f3dca8] via-[#e3c98f] to-[#c79a4c] bg-clip-text italic text-transparent">
            {headline === "supplier" ? "your branded proposal out." : "a proposal worth sending."}
          </span>
        </motion.h1>

        <motion.p variants={item} className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-white/70 md:text-lg">
          Draft the day-by-day plan with AI, pick one of eight designs, add your
          price, and send a link, PDF or WhatsApp message your client can say yes to.
        </motion.p>

        <motion.div variants={item} className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href={isAuthed ? "/dashboard" : "/signup"}
            onClick={() => !isAuthed && track("cta_clicked", { cta: "hero_primary", variant: cta })}
            className="group inline-flex items-center gap-2 rounded-full bg-[#e3c98f] px-6 py-3.5 text-sm font-semibold text-[#1a1205] shadow-[0_10px_40px_-10px_rgba(227,201,143,0.7)] transition hover:bg-[#ecd6a4]"
          >
            {isAuthed ? "Go to dashboard" : cta === "first_itinerary" ? "Build your first itinerary free" : "Start free trial"}
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
          <Link
            href="#designs"
            className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/[0.06] px-6 py-3.5 text-sm font-medium text-white backdrop-blur-sm transition hover:bg-white/10"
          >
            See the designs
          </Link>
          {video && (
            <button
              type="button"
              onClick={() => setTour(true)}
              className="inline-flex items-center gap-2 rounded-full px-4 py-3.5 text-sm font-medium text-white/80 transition hover:text-white"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 ring-1 ring-white/20"><Play className="h-3 w-3 fill-current" /></span>
              Watch the tour
            </button>
          )}
        </motion.div>
        {!isAuthed && (
          <motion.p variants={item} className="mt-4 text-xs text-white/50">
            First itinerary free · then a 7-day trial, ₹0 today · Cancel anytime
          </motion.p>
        )}
      </motion.div>

      <motion.div
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, ease: EASE, delay: 0.35 }}
        className="mt-12 px-3 sm:px-5 md:mt-14 md:px-10"
      >
        <HeroStage />
      </motion.div>

      {!isAuthed && (
        <div id="practice" className="mx-auto mt-20 max-w-3xl scroll-mt-24 px-5 text-center md:mt-24 md:px-10">
          <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#e3c98f]">
            <Sparkles className="h-3.5 w-3.5" /> Try it now, no sign-up
          </p>
          <h2 className="mt-3 font-display text-3xl text-white md:text-4xl">Paste an enquiry. Get a day-by-day plan.</h2>
          <HeroTripGenerator />
        </div>
      )}

      {video && <TourDialog open={tour} onOpenChange={setTour} src={video} poster={posterUrl} />}
    </section>
  );
}

function TourDialog({ open, onOpenChange, src, poster }: { open: boolean; onOpenChange: (o: boolean) => void; src: string; poster?: string | null }) {
  const yt = parseYouTubeId(src);
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm" />
        <DialogPrimitive.Content aria-describedby={undefined} className="fixed left-1/2 top-1/2 z-50 w-[min(1100px,94vw)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-2xl bg-black shadow-2xl outline-none">
          <DialogPrimitive.Title className="sr-only">Product tour</DialogPrimitive.Title>
          <div className="aspect-video w-full">
            {open && (yt ? (
              <iframe
                title="tripOS product tour"
                src={`https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&rel=0`}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                className="h-full w-full"
              />
            ) : (
              <video src={src} poster={poster ?? undefined} controls autoPlay playsInline className="h-full w-full" />
            ))}
          </div>
          <DialogPrimitive.Close className="absolute right-3 top-3 rounded-full bg-black/60 p-2 text-white hover:bg-black/80" aria-label="Close">
            <X className="h-4 w-4" />
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

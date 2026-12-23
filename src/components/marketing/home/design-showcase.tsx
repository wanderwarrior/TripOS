"use client";

// Landing showcase: all eight proposal designs rendered live from the sample
// trip, in a desktop frame and a phone frame, plus the full-screen gallery.

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Expand } from "lucide-react";
import { PreviewRenderer } from "@/components/preview-renderer";
import { Scaled, Swatches, TemplatePicker } from "@/components/proposals/template-gallery";
import { TEMPLATES, TEMPLATE_ORDER, type TemplateId } from "@/lib/templates";
import { SAMPLE_DATA } from "@/components/marketing/home/hero-stage";

function Doc({ template, coverOnly }: { template: TemplateId; coverOnly?: boolean }) {
  const d = SAMPLE_DATA;
  return (
    <PreviewRenderer
      template={template}
      coverOnly={coverOnly}
      trip={d.trip}
      itinerary={d.itinerary}
      pricing={d.pricing}
      segments={[]}
      agency={d.agency}
      recipientName={d.recipientName}
      meta={d.meta}
    />
  );
}

export function DesignShowcase({ signedIn = false }: { signedIn?: boolean }) {
  const [active, setActive] = useState<TemplateId>("journey");
  const [open, setOpen] = useState(false);
  const def = TEMPLATES[active];

  return (
    <section id="designs" className="relative scroll-mt-24 overflow-hidden py-24 md:py-32">
      <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-[620px] bg-[radial-gradient(50%_60%_at_50%_0%,rgb(var(--c-gold)/0.14),transparent_70%)]" />
      <div className="mx-auto max-w-6xl px-5 md:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <p className="tc-eyebrow gold">Proposal designs</p>
          <h2 className="mt-3 text-balance font-display text-4xl leading-[1.08] text-ink md:text-6xl">
            Eight designs. Not eight colour swaps.
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted md:text-lg">
            Each one has its own layout, type and artwork. Pick one per trip and
            the client link, the PDF and the WhatsApp preview all match it.
          </p>
        </div>

        {/* Design selector */}
        <div role="tablist" aria-label="Proposal designs" className="mx-auto mt-10 flex max-w-4xl snap-x gap-2 overflow-x-auto pb-2 sm:flex-wrap sm:justify-center sm:overflow-visible">
          {TEMPLATE_ORDER.map((id) => {
            const t = TEMPLATES[id];
            const on = id === active;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setActive(id)}
                className={`inline-flex shrink-0 snap-start items-center gap-2 rounded-full border px-4 py-2 text-sm transition ${
                  on ? "border-ink bg-ink text-canvas shadow-soft" : "border-line bg-paper text-ink/80 hover:border-ink/30 hover:text-ink"
                }`}
              >
                <Swatches template={id} />
                {t.name}
              </button>
            );
          })}
        </div>

        {/* Stage: desktop frame + phone frame */}
        <div className="relative mt-10 grid items-end gap-6 lg:grid-cols-[1fr_250px]">
          <div className="overflow-hidden rounded-2xl border border-line bg-paper shadow-lift">
            <div className="flex items-center gap-3 border-b border-line bg-paper-2/70 px-4 py-2.5">
              <span className="flex gap-1.5" aria-hidden>
                <i className="h-2.5 w-2.5 rounded-full bg-ink/15" />
                <i className="h-2.5 w-2.5 rounded-full bg-ink/15" />
                <i className="h-2.5 w-2.5 rounded-full bg-ink/15" />
              </span>
              <span className="mx-auto truncate rounded-md bg-canvas px-3 py-1 text-xs text-muted">
                Bali honeymoon · {def.name} design · sample
              </span>
              <button type="button" onClick={() => setOpen(true)} className="hidden items-center gap-1.5 text-xs font-medium text-ink/70 hover:text-ink sm:inline-flex">
                <Expand className="h-3.5 w-3.5" /> Full preview
              </button>
            </div>
            {/* Scrollable live proposal */}
            <div role="region" className="tc-showcase-scroll relative h-[340px] overflow-y-auto sm:h-[520px]" tabIndex={0} aria-label={`${def.name} design, sample proposal`}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={active} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
                  <Scaled width={1100}>
                    <Doc template={active} />
                  </Scaled>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          <div className="hidden lg:block">
            <div className="rounded-[38px] border border-ink/10 bg-ink p-2.5 shadow-lift">
              <div className="relative overflow-hidden rounded-[30px] bg-canvas">
                <span aria-hidden className="absolute left-1/2 top-2 z-10 h-5 w-20 -translate-x-1/2 rounded-full bg-ink" />
                <div className="h-[470px] overflow-hidden pt-7">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div key={active} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                      <Scaled width={390}>
                        <Doc template={active} coverOnly />
                      </Scaled>
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            </div>
            <p className="mt-3 text-center text-xs text-muted">What your client sees on their phone</p>
          </div>
        </div>

        {/* Caption */}
        <div className="mt-8 flex flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left">
          <div>
            <p className="font-display text-2xl text-ink">{def.name}</p>
            <p className="mt-1 text-sm text-muted">
              {def.tagline}{" "}
              <span className="text-ink/70">Best for {def.bestFor.join(", ").toLowerCase()}.</span>
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-5 py-2.5 text-sm font-medium text-ink transition hover:border-ink/30">
              <Expand className="h-4 w-4" /> Compare all 8
            </button>
            <Link href={signedIn ? "/dashboard" : "/signup"} className="group inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-canvas transition hover:bg-ink/90">
              {signedIn ? "Open my dashboard" : "Use it free"}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </div>
      </div>

      <TemplatePicker
        data={SAMPLE_DATA}
        value={active}
        open={open}
        onOpenChange={setOpen}
        title="All eight designs"
        subtitle="A sample Bali honeymoon. Your trips, logo and prices fill these in."
        footer={() => (
          <Link href={signedIn ? "/dashboard" : "/signup"} className="inline-flex items-center gap-2 rounded-full bg-gold px-5 py-2.5 text-sm font-medium text-[#0c1620] shadow-soft transition hover:brightness-105">
            {signedIn ? "Open my dashboard" : "Start free trial"} <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      />
    </section>
  );
}

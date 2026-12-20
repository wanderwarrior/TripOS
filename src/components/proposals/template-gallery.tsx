"use client";

// Design picker: every template drawn with the same trip, a full-size live
// preview of the one in focus, and a single "Use" action. Shared by the trip
// page, the proposal preview, Settings → Proposal and the marketing site.

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Check, Loader2, X } from "lucide-react";
import type { TravelSegment } from "@prisma/client";
import { PreviewRenderer, type ProposalAgency, type ProposalBranding, type ProposalMeta } from "@/components/preview-renderer";
import type { ItineraryContent } from "@/lib/ai";
import type { ProposalPricing } from "@/types";
import { TEMPLATES, TEMPLATE_ORDER, type TemplateId } from "@/lib/templates";

export type GalleryData = {
  trip: { destination: string; days: number; travelers: number; startDate: Date | string | null; travelType: string };
  itinerary: ItineraryContent | null;
  pricing: ProposalPricing | null;
  segments?: TravelSegment[];
  agency?: ProposalAgency | null;
  branding?: ProposalBranding | null;
  recipientName?: string | null;
  meta?: ProposalMeta;
};

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Renders children at a fixed design width, scaled to fit the box. */
export function Scaled({
  width,
  children,
  aspect,
  className = "",
}: {
  width: number;
  children: ReactNode;
  /** Box height ÷ width. Omit to size to the scaled content height. */
  aspect?: number;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const [height, setHeight] = useState(0);
  useIsoLayoutEffect(() => {
    const b = box.current;
    const i = inner.current;
    if (!b || !i) return;
    const measure = () => {
      setScale(b.clientWidth / width);
      setHeight(i.offsetHeight);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(b);
    ro.observe(i);
    return () => ro.disconnect();
  }, [width]);
  return (
    <div
      ref={box}
      className={`relative overflow-hidden ${className}`}
      style={{ height: aspect ? undefined : height * scale || undefined, aspectRatio: aspect ? `1 / ${aspect}` : undefined }}
    >
      <div
        ref={inner}
        aria-hidden={aspect ? true : undefined}
        style={{ width, transform: `scale(${scale})`, transformOrigin: "top left", position: "absolute", top: 0, left: 0, visibility: scale ? "visible" : "hidden" }}
      >
        {children}
      </div>
    </div>
  );
}

function render(data: GalleryData, template: TemplateId, coverOnly: boolean) {
  return (
    <PreviewRenderer
      template={template}
      coverOnly={coverOnly}
      trip={data.trip}
      itinerary={data.itinerary}
      pricing={data.pricing}
      segments={data.segments ?? []}
      agency={data.agency}
      branding={data.branding}
      recipientName={data.recipientName}
      meta={data.meta}
    />
  );
}

/** Cover of one template, scaled into a card. */
export function TemplateThumb({ data, template, className = "" }: { data: GalleryData; template: TemplateId; className?: string }) {
  return (
    <Scaled width={1100} aspect={0.7} className={`pointer-events-none select-none bg-[#0c1620] ${className}`}>
      {render(data, template, true)}
    </Scaled>
  );
}

/** Small colour swatch row for a template. */
export function Swatches({ template }: { template: TemplateId }) {
  const p = TEMPLATES[template].palette;
  return (
    <span className="inline-flex -space-x-1" aria-hidden>
      {[p.surface, p.accent, p.paper].map((c, i) => (
        <span key={i} className="h-3.5 w-3.5 rounded-full ring-2 ring-paper" style={{ background: c }} />
      ))}
    </span>
  );
}

export function TemplatePicker({
  data,
  value,
  open,
  onOpenChange,
  onChoose,
  chooseLabel = (name) => `Use ${name}`,
  title = "Choose a design",
  subtitle = "Every design uses the same itinerary and price. Pick one, then send it.",
  footer,
}: {
  data: GalleryData;
  /** The design in use now. */
  value: TemplateId;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Apply a design. Omit for a browse-only gallery. */
  onChoose?: (id: TemplateId) => Promise<void> | void;
  chooseLabel?: (name: string) => string;
  title?: string;
  subtitle?: string;
  /** Extra action next to the main button (e.g. a signup link). */
  footer?: (id: TemplateId) => ReactNode;
}) {
  const [focus, setFocus] = useState<TemplateId>(value);
  const [pending, setPending] = useState(false);
  const pane = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) setFocus(value); }, [open, value]);
  useEffect(() => { pane.current?.scrollTo({ top: 0 }); }, [focus]);
  const def = TEMPLATES[focus];

  async function choose() {
    if (!onChoose) return;
    setPending(true);
    try {
      await onChoose(focus);
      onOpenChange(false);
    } finally {
      setPending(false);
    }
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#05090d]/70 backdrop-blur-md data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          className="fixed inset-0 z-50 flex flex-col bg-canvas text-ink outline-none sm:inset-4 sm:rounded-2xl sm:border sm:border-line sm:shadow-lift overflow-hidden data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
          aria-describedby={undefined}
        >
          <div className="flex items-center justify-between gap-4 border-b border-line px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <DialogPrimitive.Title className="font-display text-xl sm:text-2xl">{title}</DialogPrimitive.Title>
              <p className="hidden text-sm text-muted sm:block">{subtitle}</p>
            </div>
            <div className="flex items-center gap-2">
              {footer?.(focus)}
              {onChoose && (
                <button
                  type="button"
                  onClick={choose}
                  disabled={pending}
                  className="inline-flex items-center gap-2 rounded-full bg-gold px-5 py-2.5 text-sm font-medium text-[#0c1620] shadow-soft transition hover:brightness-105 disabled:opacity-60"
                >
                  {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : focus === value ? <Check className="h-4 w-4" /> : null}
                  {focus === value ? `Using ${def.name}` : chooseLabel(def.name)}
                </button>
              )}
              <DialogPrimitive.Close className="rounded-full p-2 text-muted hover:bg-paper-2 hover:text-ink" aria-label="Close">
                <X className="h-5 w-5" />
              </DialogPrimitive.Close>
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
            <div role="radiogroup" aria-label="Designs" className="flex shrink-0 gap-3 overflow-x-auto border-b border-line p-3 lg:w-[340px] lg:flex-col lg:overflow-y-auto lg:overflow-x-hidden lg:border-b-0 lg:border-r lg:p-4">
              {TEMPLATE_ORDER.map((id) => {
                const t = TEMPLATES[id];
                const active = id === focus;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setFocus(id)}
                    className={`group w-[168px] shrink-0 rounded-xl border p-2 text-left transition lg:w-full ${
                      active ? "border-gold bg-paper shadow-[0_0_0_3px_rgb(var(--c-gold)/0.2)]" : "border-line bg-paper/60 hover:border-[var(--gold-line)]"
                    }`}
                  >
                    <TemplateThumb data={data} template={id} className="rounded-lg" />
                    <div className="mt-2 flex items-center justify-between gap-2 px-1">
                      <span className="font-medium text-ink">{t.name}</span>
                      <span className="flex items-center gap-1.5">
                        {id === value && <span className="rounded-full bg-ok-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-ok">In use</span>}
                        <Swatches template={id} />
                      </span>
                    </div>
                    <p className="mt-0.5 hidden px-1 text-xs leading-snug text-muted lg:block">{t.tagline}</p>
                  </button>
                );
              })}
            </div>

            <div ref={pane} className="min-h-0 flex-1 overflow-y-auto bg-[radial-gradient(circle_at_50%_0%,rgb(var(--c-gold)/0.08),transparent_60%)] p-3 sm:p-6">
              <div className="mx-auto mb-4 flex max-w-[980px] flex-wrap items-center gap-2">
                <span className="font-display text-lg">{def.name}</span>
                <span className="text-sm text-muted">· {def.tagline}</span>
                <span className="ml-auto flex flex-wrap gap-1.5">
                  {def.bestFor.map((b) => <span key={b} className="rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs text-muted">{b}</span>)}
                  {def.usesAgencyColours && <span className="rounded-full border border-[var(--gold-line)] bg-paper px-2.5 py-0.5 text-xs text-gold-deep">Uses your brand colours</span>}
                </span>
              </div>
              <div className="mx-auto max-w-[980px] overflow-hidden rounded-xl border border-line shadow-lift">
                <Scaled key={focus} width={1100}>{render(data, focus, false)}</Scaled>
              </div>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

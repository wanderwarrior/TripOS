// A labelled sample of a flagship feature on its landing page. The options
// sample is the real customer comparison component with fictional data, so
// visitors can click between options exactly as a customer would.

import { OptionComparison } from "@/components/proposals/option-comparison";
import { SupplierPicture } from "@/components/marketing/home/flagship-features";
import { SAMPLE_OPTIONS, SAMPLE_OPTION_TRAVELERS } from "@/lib/sample-options";

function SampleLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-4 flex flex-wrap items-center gap-2 text-xs text-muted">
      <span className="rounded-full bg-gold-soft px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold-deep">
        Sample
      </span>
      {children}
    </p>
  );
}

export function FeatureShowcase({
  kind,
  slug,
  option,
}: {
  kind: "supplier-import" | "package-options";
  slug: string;
  option?: string;
}) {
  if (kind === "supplier-import") {
    return (
      <section aria-label="Sample" className="mx-auto max-w-3xl px-5 md:px-10 pb-4">
        <div className="rounded-3xl border border-line bg-paper-2/50 p-4 md:p-6">
          <SampleLabel>A supplier&rsquo;s quote and the proposal made from it. Names and prices are fictional.</SampleLabel>
          <SupplierPicture />
        </div>
      </section>
    );
  }
  const selected = SAMPLE_OPTIONS.find((o) => o.id === option)?.id ?? SAMPLE_OPTIONS.find((o) => o.badge === "RECOMMENDED")!.id;
  return (
    <section id="sample" aria-label="Sample" className="mx-auto max-w-4xl px-5 md:px-10 pb-4 scroll-mt-24">
      <div className="rounded-3xl border border-line bg-paper-2/50 p-4 md:p-6">
        <SampleLabel>What your customer sees: a fictional 6-night Bali trip for 2, prices illustrative. Tap an option.</SampleLabel>
        <OptionComparison
          options={SAMPLE_OPTIONS}
          selectedId={selected}
          acceptedId={null}
          hrefFor={(id) => `/${slug}?option=${id}#sample`}
          travelers={SAMPLE_OPTION_TRAVELERS}
        />
      </div>
    </section>
  );
}

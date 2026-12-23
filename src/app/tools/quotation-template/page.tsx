import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo-meta";
import { ToolPage } from "@/components/tools/tool-page";
import { QuotationTemplate } from "@/components/tools/quotation-template";

export const metadata: Metadata = pageMeta({
  title: "Free travel quotation template (print or PDF)",
  description: "A clean travel quotation template for agents: itinerary, inclusions, exclusions and price. Fill it in and print or save as PDF. No sign-up.",
  path: "/tools/quotation-template",
});

export default function Page() {
  return (
    <ToolPage
      slug="quotation-template"
      guide={
        <>
          <h2>What a good travel quotation includes</h2>
          <p>The client&rsquo;s name and travel dates, a day-by-day plan, a clear list of what&rsquo;s included and what isn&rsquo;t, one total price, and how long the quote is valid. Listing exclusions up front avoids most disputes later.</p>
          <h2>Saving it as a PDF</h2>
          <p>Press &ldquo;Print or save as PDF&rdquo; and choose &ldquo;Save as PDF&rdquo; as the printer. Only the quotation is printed, not this page.</p>
        </>
      }
    >
      <QuotationTemplate />
    </ToolPage>
  );
}

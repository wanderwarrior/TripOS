import Link from "next/link";
import { LegalDoc } from "@/components/marketing/legal-doc";

export const dynamic = "force-dynamic";
export const metadata = { title: "Refund Policy · tripOS" };

export default function RefundPage() {
  return (
    <LegalDoc title="Refund &amp; Cancellation Policy" updated="December 2026">
      <p>
        This policy covers your tripOS subscription. It does not cover
        payments your agency collects from its own customers — those are
        governed by your agency&apos;s own terms.
      </p>

      <h2>1. Free trial</h2>
      <p>
        New agencies start on a free trial with no charge and no card required.
        You will only be billed if you choose a paid plan.
      </p>

      <h2>2. Cancellation</h2>
      <p>
        The agency owner can cancel an online subscription at any time from
        Billing. For a plan paid another way, write to us through the{" "}
        <Link href="/contact">contact form</Link> from your registered email
        address. Cancellation stops future renewals; your plan stays active
        until the end of the period you have paid for. After that your work
        stays saved, but PDFs, shareable links and new trips need an active
        plan.
      </p>

      <h2>3. Refunds</h2>
      <ul>
        <li>
          Monthly plans are non-refundable for the current period once charged.
        </li>
        <li>
          If you were charged in error or experienced a material service
          failure, contact us and we&apos;ll make it right.
        </li>
      </ul>

      <h2>4. How to request</h2>
      <p>
        Write to us through the <Link href="/contact">contact form</Link>{" "}
        using your registered email address and include your agency name. Approved refunds are
        returned to the original payment method, typically within 5–7 business
        days.
      </p>
    </LegalDoc>
  );
}

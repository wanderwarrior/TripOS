import Link from "next/link";
import { pageMeta } from "@/lib/seo-meta";
import type { Metadata } from "next";
import { LegalDoc } from "@/components/marketing/legal-doc";
import { TRIAL_MANDATE_DAYS } from "@/lib/plans";

export const metadata: Metadata = pageMeta({
  title: "Terms of Service",
  description:
    "The terms for using tripOS: accounts, the free first itinerary and 7-day trial, subscriptions, acceptable use and your data.",
  path: "/legal/terms",
});

export default function TermsPage() {
  return (
    <LegalDoc title="Terms of Service" updated="December 2026">
      <p>
        These Terms of Service (&quot;Terms&quot;) govern your access to and use
        of tripOS (the &quot;Service&quot;), operated by tripOS. By
        creating an account or using the Service, you agree to these Terms.
      </p>

      <h2>1. Accounts &amp; agencies</h2>
      <p>
        You must provide accurate information when registering an agency
        account. You are responsible for safeguarding your login credentials
        and for all activity under your account and that of team members you
        invite. The agency owner is responsible for managing team access and
        billing.
      </p>

      <h2>2. Acceptable use</h2>
      <p>You agree not to:</p>
      <ul>
        <li>use the Service for unlawful purposes or to send spam;</li>
        <li>
          upload content that infringes the rights of others or violates
          applicable law;
        </li>
        <li>
          attempt to disrupt, reverse-engineer, or gain unauthorised access to
          the Service or other agencies&apos; data;
        </li>
        <li>
          use the messaging features in breach of WhatsApp / Meta policies or
          telecom regulations.
        </li>
      </ul>

      <h2>3. Customer data</h2>
      <p>
        You retain ownership of the data you and your team enter (contacts,
        travellers, trips, financial records). You are responsible for having a
        lawful basis to store and process the personal data of your customers,
        including passport and payment details, and for complying with
        applicable data-protection law. Our handling of data is described in our{" "}
        <Link href="/legal/privacy">Privacy Policy</Link>.
      </p>

      <h2>4. Subscriptions &amp; billing</h2>
      <p>
        New agencies can build their first proposal and share or export it
        free of charge, without a payment method. To create more trips, the
        agency owner can start a {TRIAL_MANDATE_DAYS}-day free
        trial by choosing a plan and approving a recurring payment (autopay)
        through our payment partner, Razorpay. Nothing is charged for the plan
        when the trial starts; to set up autopay, Razorpay takes a ₹5
        verification payment, which is refunded automatically. Each agency can have one free trial.
      </p>
      <p>
        When the trial ends, the plan you chose starts and its monthly fee is
        charged through the autopay you approved. We email the agency owner
        before that first charge, and your bank may also notify you before
        each debit. If the owner cancels in Billing before the trial ends,
        nothing is charged and access continues until the trial&apos;s end
        date. Agencies already on a dated free trial keep their access until
        its end date, and that trial is never charged unless the owner
        chooses a plan and approves autopay. Nothing you have entered is
        deleted when a trial or plan ends.
      </p>
      <p>
        Paid plans are billed monthly in advance and renew each month until
        cancelled. Billing starts only after the agency owner chooses a plan and
        authorizes a recurring payment; with a free trial, the first charge is
        made when the trial ends. Fees are exclusive of applicable taxes
        (including GST); review the total amount payable before authorizing.
        Refunds, where applicable, are governed by our{" "}
        <Link href="/legal/refund">Refund Policy</Link>.
      </p>

      <h2>5. Third-party services</h2>
      <p>
        The Service integrates third-party providers (e.g. Razorpay, Google,
        WhatsApp and AI providers). Your use of those features is also subject to
        the respective providers&apos; terms. We are not responsible for outages
        or changes in third-party services.
      </p>

      <h2>6. Availability &amp; changes</h2>
      <p>
        We strive for high availability but do not guarantee uninterrupted
        service. We may modify or discontinue features with reasonable notice.
        We may update these Terms; continued use after changes constitutes
        acceptance.
      </p>

      <h2>7. Termination</h2>
      <p>
        The agency owner can cancel an online subscription at any time from
        Billing, or any other paid plan by writing to us through the{" "}
        <Link href="/contact">contact form</Link>. Your plan stays active until
        the end of the period you have paid for. We may suspend or terminate
        accounts that violate these Terms. On termination you may
        export your data for a reasonable period before deletion.
      </p>

      <h2>8. Limitation of liability</h2>
      <p>
        To the extent permitted by law, the Service is provided &quot;as is&quot;
        and our aggregate liability is limited to the fees you paid in the twelve
        months preceding the claim. We are not liable for indirect or
        consequential losses.
      </p>

      <h2>9. Contact</h2>
      <p>
        Questions about these Terms? Write to us through the{" "}
        <Link href="/contact">contact form</Link>.
      </p>
    </LegalDoc>
  );
}

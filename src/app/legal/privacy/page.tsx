import Link from "next/link";
import { pageMeta } from "@/lib/seo-meta";
import type { Metadata } from "next";
import { LegalDoc } from "@/components/marketing/legal-doc";

export const metadata: Metadata = pageMeta({
  title: "Privacy Policy",
  description:
    "How tripOS collects, uses and protects your agency's account data and the customer data you store, and the choices you have.",
  path: "/legal/privacy",
});

export default function PrivacyPage() {
  return (
    <LegalDoc title="Privacy Policy" updated="December 2026">
      <p>
        This Privacy Policy explains how tripOS collects, uses, and protects
        information when you use the Service. We act as a processor for the
        customer data your agency stores, and as a controller for your account
        and billing information.
      </p>

      <h2>1. Information we collect</h2>
      <ul>
        <li>
          <strong>Account data</strong> — your name, email, agency details, and
          hashed password.
        </li>
        <li>
          <strong>Agency content</strong> — contacts, travellers (including
          passport and travel details you enter), trips, quotes, invoices,
          messages, and payment records.
        </li>
        <li>
          <strong>Usage &amp; technical data</strong> — log data needed to
          operate and secure the Service.
        </li>
        <li>
          <strong>Billing data</strong> — handled by our payment processor;
          we do not store full card numbers.
        </li>
      </ul>

      <h2>2. How we use information</h2>
      <ul>
        <li>to provide, maintain, and improve the Service;</li>
        <li>to process subscriptions and send service communications;</li>
        <li>to generate AI itineraries (briefs are sent to our AI provider);</li>
        <li>to deliver messages you send via WhatsApp;</li>
        <li>to detect, prevent, and address security issues.</li>
      </ul>

      <h2>3. Sharing &amp; sub-processors</h2>
      <p>
        We share data only with sub-processors needed to run the Service —
        including our hosting provider, database, AI provider, Razorpay
        (payments), our email provider, and Meta (WhatsApp). With your consent
        (see section 4), Google and Meta also receive the measurement data
        described there. We do not sell your data.
      </p>

      <h2>4. Cookies, analytics &amp; advertising measurement</h2>
      <p>
        The banner on our website lets you choose separately whether we may use
        analytics cookies and advertising cookies. You can change your choice
        at any time from &ldquo;Cookie settings&rdquo; at the bottom of our
        website.
      </p>
      <ul>
        <li>
          <strong>Always on</strong> — cookies needed to sign you in and keep
          you secure, one that remembers your cookie choice, and first-party
          cookies (kept up to 90 days) that note which campaign, website or
          page first brought you to us. These hold campaign and page names
          only, not who you are; if you create an account, we save that
          source with your agency so we know which of our marketing works. We
          also count visits to our public pages and clicks on our sign-up
          buttons, without an identifier for you.
        </li>
        <li>
          <strong>Analytics (only if you allow it)</strong> — product
          analytics and Google Analytics, to understand how our website and
          product are used.
        </li>
        <li>
          <strong>Advertising (only if you allow it)</strong> — the Google Ads
          and Meta (Facebook/Instagram) tags, and the ad click identifiers in
          our links. When you sign up, start a trial or pay, we may then tell
          Google or Meta that this happened, so they can measure our ads. For
          Meta this includes a one-way hashed (unreadable) copy of your email
          address, an internal account reference and the browser type you
          signed up with (its &ldquo;user agent&rdquo;).
        </li>
      </ul>
      <p>
        We never send advertising or analytics platforms the contents of your
        trips, itineraries, quotes, supplier documents, or any information
        about your customers and travellers. Tracking tags do not run inside
        the app or on the proposal links you send to clients.
      </p>

      <h2>5. Data security</h2>
      <p>
        Data is isolated per agency. Access is permission-controlled, traffic is
        encrypted in transit, and passwords are stored hashed. No system is
        perfectly secure, but we take reasonable measures to protect your data.
      </p>

      <h2>6. Retention &amp; your rights</h2>
      <p>
        We retain data for as long as your account is active. You may request
        export or deletion of your agency&apos;s data, subject to legal
        retention requirements (e.g. tax invoices). Your customers&apos; rights
        requests should be directed to your agency, for whom you are the
        controller.
      </p>

      <h2>7. International &amp; legal basis</h2>
      <p>
        We process data in line with applicable Indian data-protection law
        (including the DPDP Act) and other laws relevant to your use.
      </p>

      <h2>8. Contact</h2>
      <p>
        Privacy questions or requests? Write to us through the{" "}
        <Link href="/contact">contact form</Link> and mention
        &ldquo;Privacy&rdquo; in your message.
      </p>
    </LegalDoc>
  );
}

import { PageShell } from "@/components/page-shell";
import { MarketingShell } from "@/components/marketing/marketing-shell";

// The Help centre is public so prospects can read how things work before
// signing up (and search engines can index it). Signed-in users keep the app
// frame with the sidebar; guests get the marketing chrome.
export function HelpShell({
  signedIn,
  children,
}: {
  signedIn: boolean;
  children: React.ReactNode;
}) {
  if (signedIn) return <PageShell>{children}</PageShell>;
  return (
    <MarketingShell>
      <div className="mx-auto w-full max-w-[1180px] px-5 md:px-8 pt-10 md:pt-14 pb-16">
        {children}
      </div>
    </MarketingShell>
  );
}

// Meta Pixel base code, as Meta publishes it in Events Manager, unminified and
// typed so it can be tested. The official snippet:
//
//   !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
//   n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
//   n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
//   t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}
//   (window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
//
// It defines fbq, which queues calls until fbevents.js arrives, and registers
// it as _fbq, which fbevents.js uses to recognise its own loader. Without
// _fbq, Meta logs "Multiple pixels with conflicting versions". It inserts
// fbevents.js once. If fbq already exists it does nothing, so the library can
// never load twice. `fbq('init')` and the PageView are left to the caller
// (see components/marketing-tags.tsx), which only runs this after consent.

export const META_SDK_URL = "https://connect.facebook.net/en_US/fbevents.js";

export type MetaFbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[];
  push: unknown;
  loaded: boolean;
  version: string;
  /** Stops fbevents.js sending its own PageView on history changes. */
  disablePushState?: boolean;
  /** Added by fbevents.js once it has loaded. */
  getState?: () => { pixels?: { id: string }[] };
};

type MetaHost = { fbq?: MetaFbq; _fbq?: MetaFbq };
type ScriptHost = Pick<Document, "createElement" | "getElementsByTagName" | "head">;

/** Install Meta's base code. Returns false if fbq was already there. */
export function installMetaBaseCode(f: MetaHost = window, b: ScriptHost = document): boolean {
  if (f.fbq) return false;
  const n = function () {
    // Meta's queue takes the Arguments object itself, as in the snippet.
    if (n.callMethod) n.callMethod.apply(n, arguments as unknown as unknown[]);
    else n.queue.push(arguments);
  } as MetaFbq;
  f.fbq = n;
  if (!f._fbq) f._fbq = n;
  n.push = n;
  n.loaded = true;
  n.version = "2.0";
  n.queue = [];
  const t = b.createElement("script");
  t.async = true;
  t.src = META_SDK_URL;
  const s = b.getElementsByTagName("script")[0];
  if (s?.parentNode) s.parentNode.insertBefore(t, s);
  else b.head.appendChild(t);
  return true;
}

/** True once fbevents.js has loaded and initialised this pixel. */
export function metaPixelInitialised(fbq: MetaFbq | undefined, pixelId: string): boolean {
  return !!fbq?.getState?.().pixels?.some((p) => p.id === pixelId);
}

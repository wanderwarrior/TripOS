// Product switches for features held back from the self-serve plans.

/**
 * WhatsApp Cloud API sending — the Communications inbox, message templates,
 * automations, delivery tracking and in-app sends — is not part of the
 * Starter or Pro plans. It stays in the codebase for custom development and
 * is switched on per deployment with NEXT_PUBLIC_ENABLE_WHATSAPP_API=1
 * (read at build time). Click-to-chat wa.me links work regardless.
 */
export const WHATSAPP_API_ENABLED =
  process.env.NEXT_PUBLIC_ENABLE_WHATSAPP_API === "1";

export const WHATSAPP_API_UNAVAILABLE =
  "WhatsApp sending from tripOS is available on custom plans only. Use “Open in WhatsApp” instead.";

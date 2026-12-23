/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
  async headers() {
    // Baseline browser protections for every response. Pages may be framed
    // only by our own origin (the studio previews the proposal in an iframe).
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
        ],
      },
    ];
  },
  async redirects() {
    // WhatsApp Cloud API sending is a custom-plan feature (src/lib/features.ts).
    // Without it, the setup article is replaced by the click-to-chat one and
    // old Communications links go to the dashboard.
    // Temporary (307): both come back when the flag is on.
    if (process.env.NEXT_PUBLIC_ENABLE_WHATSAPP_API === "1") return [];
    return [
      {
        source: "/help/connect-whatsapp",
        destination: "/help/share-on-whatsapp",
        permanent: false,
      },
      // Communications (WhatsApp inbox, templates, automations) is hidden too.
      {
        source: "/communications/:path*",
        destination: "/dashboard",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;

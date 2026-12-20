import { syncSubscription, validSignature } from "@/server/services/agency-billing";

export const runtime = "nodejs";
export async function POST(request: Request) {
  const raw = await request.text();
  if (!validSignature(raw,request.headers.get("x-razorpay-signature") || "")) {
    return new Response(null,{status:401});
  }
  let id: unknown;
  try {
    const event = JSON.parse(raw);
    id = event.payload?.subscription?.entity?.id;
    if (!event.event?.startsWith("subscription.") || typeof id !== "string") return new Response(null,{status:204});
    // Razorpay sends several events for one change at the same moment. Each sync
    // re-reads the subscription, so a sync that lost the race just runs again.
    for (let attempt = 1; ; attempt++) {
      try {
        await syncSubscription(id);
        break;
      } catch (error) {
        if (attempt >= 3 || !(error instanceof Error) || error.message !== "Concurrent sync") throw error;
      }
    }
    return new Response(null,{status:204});
  } catch (error) {
    // Razorpay retries a 503. Log why, without the payload.
    console.error("subscription webhook not applied", typeof id === "string" ? id : "-",
      error instanceof Error ? error.message : "unknown");
    return new Response(null,{status:503});
  }
}

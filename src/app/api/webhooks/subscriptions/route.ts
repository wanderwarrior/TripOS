import { syncSubscription, validSignature } from "@/server/services/agency-billing";

export const runtime = "nodejs";
export async function POST(request: Request) {
  const raw = await request.text();
  if (!validSignature(raw,request.headers.get("x-razorpay-signature") || "")) {
    return new Response(null,{status:401});
  }
  try {
    const event = JSON.parse(raw);
    const id = event.payload?.subscription?.entity?.id;
    if (event.event?.startsWith("subscription.") && id) await syncSubscription(id);
    return new Response(null,{status:204});
  } catch {
    return new Response(null,{status:503});
  }
}

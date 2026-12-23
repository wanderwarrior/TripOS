import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  trip: { findFirst: vi.fn(async () => ({ id: "t1", agencyId: "agency-1" })) },
  itinerary: { findUnique: vi.fn(), updateMany: vi.fn(), create: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => ({
  requireAgency: async () => ({ agencyId: "agency-1" }),
  assertCan: async () => ({ id: "user-1" }),
}));
vi.mock("@/server/services/subscription", () => ({ requireDelivery: vi.fn(), withGeneration: vi.fn() }));
vi.mock("@/server/services/trip-photos", () => ({ anotherPhoto: vi.fn(), attachTripPhotos: vi.fn() }));

import { saveItineraryAction } from "./itineraries";

const content = { summary: "Hi", days: [{ title: "Day 1", summary: "Arrive" }] } as never;
const loaded = "2026-12-20T10:00:00.000Z";
const saved = new Date("2026-12-20T10:05:00.000Z");

beforeEach(() => {
  vi.clearAllMocks();
  db.itinerary.findUnique.mockImplementation(async (args: { where: { id?: string } }) =>
    args.where.id ? { updatedAt: saved } : { id: "i1" }
  );
});

describe("saving an itinerary from a possibly stale tab", () => {
  it("saves only if the itinerary is still the version this tab loaded", async () => {
    db.itinerary.updateMany.mockResolvedValue({ count: 1 });
    const res = await saveItineraryAction("t1", content, { baseVersion: loaded });
    expect(db.itinerary.updateMany.mock.calls[0][0].where).toEqual({ id: "i1", updatedAt: new Date(loaded) });
    expect(res).toEqual({ ok: true, version: saved.toISOString() });
  });

  it("reports a conflict instead of overwriting newer content", async () => {
    db.itinerary.updateMany.mockResolvedValue({ count: 0 });
    const res = await saveItineraryAction("t1", content, { baseVersion: loaded });
    expect(res).toEqual({ ok: false, conflict: true });
  });

  it("without a base version (the detailed editor) it saves as before", async () => {
    db.itinerary.updateMany.mockResolvedValue({ count: 1 });
    const res = await saveItineraryAction("t1", content);
    expect(db.itinerary.updateMany.mock.calls[0][0].where).toEqual({ id: "i1" });
    expect(res.ok).toBe(true);
  });

  it("only touches trips of the caller's agency", async () => {
    db.trip.findFirst.mockResolvedValueOnce(null as never);
    await expect(saveItineraryAction("foreign", content)).rejects.toThrow("Trip not found");
    expect(db.itinerary.updateMany).not.toHaveBeenCalled();
  });
});

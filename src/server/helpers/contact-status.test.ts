import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  contact: { findUnique: vi.fn(), update: vi.fn() },
  trip: { findMany: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));

import { recomputeContactStatus } from "./contact-status";

const booked = [{ quotes: [{ status: "ACCEPTED" }], bookings: [{ id: "b1" }] }];
beforeEach(() => vi.clearAllMocks());

describe("contact status from its trips", () => {
  it("a booking makes the contact WON and a customer", async () => {
    db.contact.findUnique.mockResolvedValue({ status: "QUOTED", convertedAt: null });
    db.trip.findMany.mockResolvedValue(booked);
    await recomputeContactStatus("c1");
    const data = db.contact.update.mock.calls[0][0].data;
    expect(data.status).toBe("WON");
    expect(data.convertedAt).toBeInstanceOf(Date);
  });

  it("an already-WON contact without convertedAt still becomes a customer", async () => {
    db.contact.findUnique.mockResolvedValue({ status: "WON", convertedAt: null });
    db.trip.findMany.mockResolvedValue(booked);
    await recomputeContactStatus("c1");
    expect(db.contact.update.mock.calls[0][0].data).toEqual({ convertedAt: expect.any(Date) });
  });

  it("keeps the original customer-since date", async () => {
    db.contact.findUnique.mockResolvedValue({ status: "WON", convertedAt: new Date("2026-01-01") });
    db.trip.findMany.mockResolvedValue(booked);
    await recomputeContactStatus("c1");
    expect(db.contact.update).not.toHaveBeenCalled();
  });

  it("never touches a contact parked as LOST, and quotes alone don't make a customer", async () => {
    db.contact.findUnique.mockResolvedValue({ status: "LOST", convertedAt: null });
    await recomputeContactStatus("c1");
    db.contact.findUnique.mockResolvedValue({ status: "NEW", convertedAt: null });
    db.trip.findMany.mockResolvedValue([{ quotes: [{ status: "SENT" }], bookings: [] }]);
    await recomputeContactStatus("c1");
    expect(db.contact.update).toHaveBeenCalledTimes(1);
    expect(db.contact.update.mock.calls[0][0].data).toEqual({ status: "QUOTED" });
  });
});

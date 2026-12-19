import type { TripStatus } from "@prisma/client";

// How far along a trip is, in the agent's words. Used by trip cards, the
// dashboard and lists so every screen describes a trip the same way.

/** Number of stages a trip moves through (cancelled trips show none). */
export const TRIP_STAGE_COUNT = 6;

/** 1-based stage reached for each status. */
export const TRIP_STAGE: Record<TripStatus, number> = {
  PLANNING: 1,
  QUOTED: 2,
  BOOKED: 3,
  VENDOR_CONFIRMATION_PENDING: 3,
  PARTIALLY_CONFIRMED: 4,
  READY_TO_TRAVEL: 5,
  IN_PROGRESS: 5,
  COMPLETED: 6,
  CANCELLED: 0,
};

/** The one thing to know (or do) next. */
export const TRIP_NEXT_STEP: Record<TripStatus, string> = {
  PLANNING: "Next: add prices and send the proposal",
  QUOTED: "Proposal sent · waiting for the client",
  BOOKED: "Booked · next, confirm suppliers",
  VENDOR_CONFIRMATION_PENDING: "Waiting for suppliers to confirm",
  PARTIALLY_CONFIRMED: "Some suppliers confirmed · chase the rest",
  READY_TO_TRAVEL: "All confirmed · send vouchers before departure",
  IN_PROGRESS: "Travelling now",
  COMPLETED: "Trip completed · ask for a review or referral",
  CANCELLED: "Cancelled",
};

/** Status dot colour, readable on white and on photos. */
export const TRIP_STATUS_DOT: Record<TripStatus, string> = {
  PLANNING: "#9BA0A6",
  QUOTED: "#C8A96A",
  BOOKED: "#7B8FB2",
  VENDOR_CONFIRMATION_PENDING: "#DCAC5C",
  PARTIALLY_CONFIRMED: "#DCAC5C",
  READY_TO_TRAVEL: "#5C8C69",
  IN_PROGRESS: "#7B8FB2",
  COMPLETED: "#5C8C69",
  CANCELLED: "#C0533F",
};

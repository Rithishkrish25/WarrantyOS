import { describe, it, expect } from "vitest";
import {
  warrantyExpiry, warrantyState, isDuplicateClaim, canTransition, nextStatuses,
  calculatePayout, rankTechnicians, scoreTechnician,
} from "../src/lib/domain";

describe("warranty calculation", () => {
  it("adds months correctly", () => {
    expect(warrantyExpiry("2026-01-15", 24)).toBe("2028-01-15");
    expect(warrantyExpiry("2026-12-13", 12)).toBe("2027-12-13");
  });
  it("clamps month-end", () => {
    expect(warrantyExpiry("2026-01-31", 1)).toBe("2026-02-28");
    expect(warrantyExpiry("2024-01-31", 1)).toBe("2024-02-29"); // leap year
    expect(warrantyExpiry("2026-08-31", 6)).toBe("2027-02-28");
  });
  it("classifies warranty state", () => {
    expect(warrantyState("2027-06-01", "2026-12-13")).toBe("active");
    expect(warrantyState("2027-01-20", "2026-12-13")).toBe("expiring");
    expect(warrantyState("2026-12-01", "2026-12-13")).toBe("expired");
    expect(warrantyState(null, "2026-12-13")).toBe("not-activated");
  });
});

describe("duplicate claim logic", () => {
  const existing = [
    { unitId: 1, category: "Cooling issue", status: "Assigned" },
    { unitId: 1, category: "Water leakage", status: "Closed" },
    { unitId: 2, category: "Cooling issue", status: "New" },
  ];
  it("blocks same unit + same category while open", () => {
    expect(isDuplicateClaim(existing, 1, "Cooling issue")).toBe(true);
    expect(isDuplicateClaim(existing, 1, "cooling ISSUE")).toBe(true);
  });
  it("allows different category, closed history, other units", () => {
    expect(isDuplicateClaim(existing, 1, "Water leakage")).toBe(false);
    expect(isDuplicateClaim(existing, 1, "Unusual noise")).toBe(false);
    expect(isDuplicateClaim(existing, 3, "Cooling issue")).toBe(false);
  });
});

describe("claim state machine", () => {
  it("allows the happy path in order", () => {
    const flow = ["New", "Verified", "Assigned", "Technician On The Way", "Diagnosis",
      "Waiting For Part", "Repaired", "Quality Check", "Closed"];
    for (let i = 0; i < flow.length - 1; i++) expect(canTransition(flow[i], flow[i + 1])).toBe(true);
    expect(canTransition("Diagnosis", "Repaired")).toBe(true); // part not needed
  });
  it("rejects skipping and going backwards", () => {
    expect(canTransition("New", "Closed")).toBe(false);
    expect(canTransition("New", "Assigned")).toBe(false);
    expect(canTransition("Repaired", "Diagnosis")).toBe(false);
    expect(canTransition("Closed", "New")).toBe(false);
    expect(nextStatuses("Closed")).toEqual([]);
  });
});

describe("payout calculation", () => {
  it("labour + 18% parts margin + SLA bonus + first-time fix", () => {
    const p = calculatePayout({ labourCost: 650, partsCost: 2950, slaMet: true, firstTimeFix: true });
    expect(p.labour).toBe(650);
    expect(p.partsMargin).toBe(531);
    expect(p.slaAdjustment).toBe(Math.round(1181 * 0.05) + 150);
    expect(p.total).toBe(650 + 531 + p.slaAdjustment);
  });
  it("penalises SLA breach", () => {
    const p = calculatePayout({ labourCost: 650, partsCost: 0, slaMet: false, firstTimeFix: false });
    expect(p.slaAdjustment).toBe(-65);
    expect(p.total).toBe(585);
  });
  it("never goes negative", () => {
    expect(calculatePayout({ labourCost: 0, partsCost: 0, slaMet: false, firstTimeFix: false }).total).toBe(0);
  });
});

describe("technician assignment scoring", () => {
  const techs = [
    { id: 1, name: "Local expert", skills: ["Cooling"], pincode: "626117", available: true, openJobs: 0, rating: 4.8 },
    { id: 2, name: "Far away", skills: ["Motor"], pincode: "600042", available: true, openJobs: 0, rating: 4.8 },
    { id: 3, name: "On leave", skills: ["Cooling"], pincode: "626117", available: false, openJobs: 0, rating: 5 },
    { id: 4, name: "Busy local", skills: ["Cooling"], pincode: "626117", available: true, openJobs: 5, rating: 4.8 },
  ];
  it("ranks same-pincode skilled free technician first", () => {
    const ranked = rankTechnicians(techs, "626117", "Cooling issue");
    expect(ranked[0].id).toBe(1);
    expect(ranked[0].reasons.join(" ")).toContain("Same pincode");
  });
  it("unavailable technician scores -1", () => {
    expect(scoreTechnician(techs[2], "626117", "Cooling issue").score).toBe(-1);
  });
  it("workload reduces score", () => {
    const free = scoreTechnician(techs[0], "626117", "Cooling issue").score;
    const busy = scoreTechnician(techs[3], "626117", "Cooling issue").score;
    expect(busy).toBeLessThan(free);
  });
});

import { describe, expect, it } from "vitest";
import {
  buildCandidateReferralCode,
  canGrantReferrerBonus,
  MAX_REWARDED_REFERRALS_PER_MONTH,
  normalizeRefCode,
  REFERRAL_BONUS_AMOUNT,
} from "../../src/services/growth.js";

describe("Sphera Growth & Referral Engine (Option B)", () => {
  it("normalizes referral and ambassador codes safely", () => {
    expect(normalizeRefCode(" sarah_237 ")).toBe("SARAH_237");
    expect(normalizeRefCode("Max-Douala!")).toBe("MAX-DOUALA");
    expect(normalizeRefCode("a")).toBeNull();
    expect(normalizeRefCode("")).toBeNull();
    expect(normalizeRefCode(null)).toBeNull();
    expect(normalizeRefCode("a".repeat(40))).toBeNull();
  });

  it("builds readable uppercase referral codes from accented names", () => {
    const code = buildCandidateReferralCode("Élodie", "elodie237");
    expect(code).toMatch(/^[A-Z0-9]{7,8}$/);
    expect(code.startsWith("ELOD")).toBe(true);
  });

  it("enforces the monthly anti-fraud referral bonus cap", () => {
    expect(REFERRAL_BONUS_AMOUNT).toBe(3);
    expect(MAX_REWARDED_REFERRALS_PER_MONTH).toBe(5);
    expect(canGrantReferrerBonus(0)).toBe(true);
    expect(canGrantReferrerBonus(4)).toBe(true);
    expect(canGrantReferrerBonus(5)).toBe(false);
    expect(canGrantReferrerBonus(12)).toBe(false);
  });
});

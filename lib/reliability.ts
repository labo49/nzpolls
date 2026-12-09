import accuracyData from "@/data/pollsterAccuracy.json";
import { computeAccuracy2026 } from "./accuracy2026";

export type ReliabilityTier = "high" | "moderate" | "lower" | "unrated";

export interface Reliability {
  tier: ReliabilityTier;
  meanAbsError?: number;
  /** Which election the rating is measured against. */
  year?: 2026 | 2023;
}

export const RELIABILITY_METHODOLOGY = accuracyData.methodology;

const ratings2023 = new Map(accuracyData.ratings.map((r) => [r.pollster, r.meanAbsError]));
const ratings2026 = new Map((computeAccuracy2026()?.ratings ?? []).map((r) => [r.pollster, r.meanAbsError]));

// Thresholds are round numbers tied to what the error actually means in
// polling terms (a single-party sampling margin at n~1000 is roughly ±3pp),
// not a forced even split of however many pollsters happen to be rated --
// with only ~6 rated houses, ranking by raw order would manufacture
// distinctions between pollsters whose errors differ by hundredths of a point.
export function classify(meanAbsError: number): ReliabilityTier {
  if (meanAbsError <= 1.0) return "high";
  if (meanAbsError <= 2.0) return "moderate";
  return "lower";
}

/** Rated on the 2026 election where the pollster had a final poll close
 * enough to it (lib/accuracy2026.ts), otherwise on 2023. */
export function getReliability(pollster: string): Reliability {
  const err2026 = ratings2026.get(pollster);
  if (err2026 !== undefined) return { tier: classify(err2026), meanAbsError: err2026, year: 2026 };
  const err2023 = ratings2023.get(pollster);
  if (err2023 !== undefined) return { tier: classify(err2023), meanAbsError: err2023, year: 2023 };
  return { tier: "unrated" };
}

const TIER_WORDS: Record<Exclude<ReliabilityTier, "unrated">, string> = {
  high: "High accuracy",
  moderate: "Moderate accuracy",
  lower: "Lower accuracy",
};

export function tierLabel(reliability: Reliability): string {
  if (reliability.tier === "unrated" || reliability.year === undefined) {
    return "No final pre-election poll on record";
  }
  return `${TIER_WORDS[reliability.tier]} in ${reliability.year}`;
}

/** The full tooltip text, e.g. "High accuracy in 2026 — avg. 0.48pp off the actual 2026 result". */
export function describeReliability(reliability: Reliability): string {
  if (reliability.meanAbsError === undefined || reliability.year === undefined) return tierLabel(reliability);
  return `${tierLabel(reliability)} — avg. ${reliability.meanAbsError}pp off the actual ${reliability.year} result`;
}

// From the app's status palette -- good/warning/serious, plus a neutral for
// "no data" (never implied as a judgment, just missing information).
export const TIER_COLOR: Record<ReliabilityTier, { light: string; dark: string }> = {
  high: { light: "#0ca30c", dark: "#0ca30c" },
  moderate: { light: "#fab219", dark: "#fab219" },
  lower: { light: "#d03b3b", dark: "#e66767" },
  unrated: { light: "#c3c2b7", dark: "#52514e" },
};

import pollsData from "@/data/polls.json";
import { BLOCS } from "./blocs";
import type { PartyCode } from "./parties";
import { actualPolls, latestPollOfPolls } from "./pollOfPolls";
import type { Poll } from "./types";

/** The parties every pollster reports and every rating compares. */
export const RATED_PARTIES: PartyCode[] = ["NAT", "LAB", "GRN", "ACT", "NZF", "TPM", "TOP"];

/** A "final poll" older than this before election day is not rated: it
 * measures how much opinion moved since, not how good the method is. */
export const MAX_FINAL_POLL_AGE_DAYS = 30;

const RESULT_POLLSTER = "2026 election result";

export interface PartyError2026 {
  party: PartyCode;
  polled: number;
  actual: number;
  /** Polled minus actual, in percentage points (negative = too low). */
  error: number;
}

export interface Rating2026 {
  pollster: string;
  finalPollDate: string;
  daysBeforeElection: number;
  sourceUrl: string | null;
  sampleSize: number | null;
  meanAbsError: number;
  breakdown: PartyError2026[];
  biggestMiss: PartyError2026;
  /** Polled minus actual for each bloc's combined vote. */
  rightBlocError: number;
  leftBlocError: number;
}

export interface Accuracy2026 {
  electionDate: string;
  actualResult: Partial<Record<PartyCode, number>>;
  ratings: Rating2026[];
  omitted: { pollster: string; reason: string }[];
  /** The site's own poll-of-polls average on the eve of the election. */
  pollOfPolls: { date: string; meanAbsError: number; biggestMiss: PartyError2026 } | null;
  /** Average of every rated pollster's polled-minus-actual, per party. */
  averageSignedError: Partial<Record<PartyCode, number>>;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;

function breakdownFor(results: Partial<Record<PartyCode, number>>, actual: Partial<Record<PartyCode, number>>) {
  return RATED_PARTIES.filter((p) => results[p] !== undefined && actual[p] !== undefined).map((party) => ({
    party,
    polled: results[party] as number,
    actual: actual[party] as number,
    error: round((results[party] as number) - (actual[party] as number), 2),
  }));
}

function meanAbs(breakdown: PartyError2026[]): number {
  return round(breakdown.reduce((sum, b) => sum + Math.abs(b.error), 0) / breakdown.length, 2);
}

function biggest(breakdown: PartyError2026[]): PartyError2026 {
  return breakdown.reduce((a, b) => (Math.abs(b.error) > Math.abs(a.error) ? b : a));
}

function blocError(key: "RIGHT" | "LEFT", polled: Partial<Record<PartyCode, number>>, actual: Partial<Record<PartyCode, number>>) {
  const members = BLOCS.find((b) => b.key === key)!.members;
  const sum = (r: Partial<Record<PartyCode, number>>) => members.reduce((s, p) => s + (r[p] ?? 0), 0);
  return round(sum(polled) - sum(actual), 2);
}

/** Scores each pollster's final poll before the 2026 election against the
 * official result (the "2026 election result" row in data/polls.json). */
export function computeAccuracy2026(polls: Poll[] = pollsData as Poll[]): Accuracy2026 | null {
  const result = polls.find((p) => p.pollster === RESULT_POLLSTER);
  if (!result) return null;
  const electionDate = result.date;
  const actual = result.results;
  const electionTime = new Date(electionDate).getTime();

  const surveys = actualPolls(polls).filter((p) => p.date < electionDate);
  const latest = new Map<string, Poll>();
  for (const p of surveys) {
    const existing = latest.get(p.pollster);
    if (!existing || existing.date < p.date) latest.set(p.pollster, p);
  }

  const ratings: Rating2026[] = [];
  const omitted: Accuracy2026["omitted"] = [];
  for (const [pollster, poll] of latest) {
    const days = Math.round((electionTime - new Date(poll.date).getTime()) / DAY_MS);
    if (days > MAX_FINAL_POLL_AGE_DAYS) {
      omitted.push({
        pollster,
        reason: `Its last poll before the election was ${days} days out (${poll.date}), beyond the ${MAX_FINAL_POLL_AGE_DAYS}-day cutoff, so it would measure how much opinion moved since rather than the pollster's method.`,
      });
      continue;
    }
    const breakdown = breakdownFor(poll.results, actual);
    ratings.push({
      pollster,
      finalPollDate: poll.date,
      daysBeforeElection: days,
      sourceUrl: poll.sourceUrl,
      sampleSize: poll.sampleSize,
      meanAbsError: meanAbs(breakdown),
      breakdown,
      biggestMiss: biggest(breakdown),
      rightBlocError: blocError("RIGHT", poll.results, actual),
      leftBlocError: blocError("LEFT", poll.results, actual),
    });
  }
  ratings.sort((a, b) => a.meanAbsError - b.meanAbsError);
  // Only houses that still poll near the election: a pollster whose last
  // poll is years old (e.g. a one-off commissioned series) isn't listed.
  const relevantOmitted = omitted.filter((o) => {
    const poll = latest.get(o.pollster)!;
    return electionTime - new Date(poll.date).getTime() <= 365 * DAY_MS;
  });

  const eve = latestPollOfPolls(polls.filter((p) => p.date < electionDate));
  let pollOfPolls: Accuracy2026["pollOfPolls"] = null;
  if (eve) {
    const breakdown = breakdownFor(eve.results, actual);
    pollOfPolls = { date: eve.date, meanAbsError: meanAbs(breakdown), biggestMiss: biggest(breakdown) };
  }

  const averageSignedError: Partial<Record<PartyCode, number>> = {};
  for (const party of RATED_PARTIES) {
    const errors = ratings.flatMap((r) => r.breakdown.filter((b) => b.party === party).map((b) => b.error));
    if (errors.length > 0) averageSignedError[party] = round(errors.reduce((a, b) => a + b, 0) / errors.length, 2);
  }

  return { electionDate, actualResult: actual, ratings, omitted: relevantOmitted, pollOfPolls, averageSignedError };
}

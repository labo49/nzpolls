import accuracyData from "@/data/pollsterAccuracy.json";
import ColorBadge from "@/components/ColorBadge";
import { type Accuracy2026, type Rating2026 } from "@/lib/accuracy2026";
import { PARTY_BY_CODE, type PartyCode } from "@/lib/parties";
import { classify, getReliability, TIER_COLOR, tierLabel } from "@/lib/reliability";

const errors2023 = new Map(accuracyData.ratings.map((r) => [r.pollster, r.meanAbsError]));

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-NZ", { day: "numeric", month: "short" });
}

/** One decimal place, rounding halves away from zero (3.55 -> "3.6";
 * toFixed would give "3.5" because 3.55 is stored as 3.5499...). */
function oneDp(n: number): string {
  return (Math.round(Math.abs(n) * 10 + 1e-9) / 10).toFixed(1);
}

/** Signed percentage points to one decimal, with a true minus sign. */
function signed(n: number): string {
  const text = oneDp(n);
  if (text === "0.0") return text;
  return `${n > 0 ? "+" : "−"}${text}`;
}

function partyName(code: PartyCode): string {
  return PARTY_BY_CODE[code].name;
}

function Findings({ data }: { data: Accuracy2026 }) {
  const best = data.ratings[0];
  const biggestBlocMiss = data.ratings.reduce((a, b) => (Math.abs(b.rightBlocError) > Math.abs(a.rightBlocError) ? b : a));
  const improvements = data.ratings
    .filter((r) => errors2023.has(r.pollster))
    .map((r) => ({ r, change: r.meanAbsError - (errors2023.get(r.pollster) ?? 0) }))
    .sort((a, b) => a.change - b.change);
  const mostImproved = improvements[0];
  const worsened = improvements.filter((i) => i.change > 0.1);
  const avg = data.averageSignedError;
  const avgParts = (Object.entries(avg) as [PartyCode, number][])
    .filter(([, v]) => Math.abs(v) >= 0.6)
    .sort((a, b) => a[1] - b[1]);
  const tooLow = avgParts.filter(([, v]) => v < 0);
  const tooHigh = avgParts.filter(([, v]) => v > 0);
  const list = (parts: [PartyCode, number][]) =>
    parts.map(([code, v]) => `${partyName(code)} (${signed(v)})`).join(" and ");
  const beatenBy = data.pollOfPolls ? data.ratings.filter((r) => r.meanAbsError < data.pollOfPolls!.meanAbsError) : [];
  const talbot = data.omitted.find((o) => o.pollster === "Talbot Mills");
  const talbot2023 = errors2023.get("Talbot Mills");
  const worstMiss = Math.max(...best.breakdown.map((b) => Math.abs(b.error)));

  return (
    <ul className="list-disc space-y-2 pl-5 text-sm text-neutral-700 dark:text-neutral-300">
      <li>
        <strong className="font-semibold">{best.pollster} was best.</strong> It was within{" "}
        {oneDp(worstMiss)} points on every party
        {errors2023.has(best.pollster) && (
          <>
            , and its error went from {errors2023.get(best.pollster)?.toFixed(2)} in 2023 to {best.meanAbsError.toFixed(2)}
          </>
        )}
        .
      </li>
      {biggestBlocMiss.rightBlocError < -2 && (
        <li>
          <strong className="font-semibold">{biggestBlocMiss.pollster} leaned left.</strong> It had{" "}
          {partyName(biggestBlocMiss.biggestMiss.party)} {oneDp(biggestBlocMiss.biggestMiss.error)}{" "}
          points too {biggestBlocMiss.biggestMiss.error < 0 ? "low" : "high"} and the right bloc{" "}
          {oneDp(biggestBlocMiss.rightBlocError)} too low, the biggest bloc miss of anyone. Its overall
          score looks fine only because its other parties were close.
        </li>
      )}
      {(tooLow.length > 0 || tooHigh.length > 0) && (
        <li>
          <strong className="font-semibold">The polls missed in the same directions.</strong> On average they had{" "}
          {tooLow.length > 0 && <>{list(tooLow)} too low</>}
          {tooLow.length > 0 && tooHigh.length > 0 && ", and "}
          {tooHigh.length > 0 && <>{list(tooHigh)} too high</>}. Te Pāti Māori finished on{" "}
          {data.actualResult.TPM}% of the party vote.
        </li>
      )}
      {mostImproved && mostImproved.change < 0 && (
        <li>
          <strong className="font-semibold">{mostImproved.r.pollster} improved the most</strong> (
          {errors2023.get(mostImproved.r.pollster)?.toFixed(2)} → {mostImproved.r.meanAbsError.toFixed(2)}).
          {worsened.map(({ r }) => (
            <span key={r.pollster}>
              {" "}
              <strong className="font-semibold">{r.pollster} got slightly worse</strong> ({errors2023.get(r.pollster)?.toFixed(2)} →{" "}
              {r.meanAbsError.toFixed(2)}).
            </span>
          ))}
        </li>
      )}
      {talbot && (
        <li>
          <strong className="font-semibold">Talbot Mills isn&apos;t scored on 2026.</strong>
          {talbot2023 !== undefined && <> It was the most accurate pollster in 2023 ({talbot2023}), but</>} its only poll
          in the last three months was a subscription-only one from August. Scoring that against the result would
          measure how much opinion moved since, not the method, so the site keeps its 2023 rating.
        </li>
      )}
      {data.pollOfPolls && (
        <li>
          <strong className="font-semibold">
            The average beat everyone
            {beatenBy.length > 0 ? ` except ${beatenBy.map((r) => r.pollster).join(" and ")}` : ""}
          </strong>
          , at {data.pollOfPolls.meanAbsError.toFixed(2)}. That&apos;s the case for averaging pollsters rather than trusting any
          one.
        </li>
      )}
    </ul>
  );
}

function SummaryRow({ rating }: { rating: Rating2026 }) {
  const reliability = getReliability(rating.pollster);
  return (
    <tr className="border-b border-black/5 last:border-0 dark:border-white/5">
      <th scope="row" className="px-3 py-2 text-left font-medium text-neutral-900 dark:text-neutral-100">
        {rating.pollster}
      </th>
      <td className="px-2 py-2 tabular-nums text-neutral-600 dark:text-neutral-300">
        {rating.sourceUrl ? (
          <a
            href={rating.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-neutral-300 underline-offset-2 hover:decoration-neutral-500 dark:decoration-neutral-600"
          >
            {formatDate(rating.finalPollDate)}
          </a>
        ) : (
          formatDate(rating.finalPollDate)
        )}
      </td>
      <td className="px-2 py-2 text-right font-semibold tabular-nums">{rating.meanAbsError.toFixed(2)}</td>
      <td className="px-2 py-2 text-right tabular-nums text-neutral-600 dark:text-neutral-300">
        {errors2023.has(rating.pollster) ? errors2023.get(rating.pollster)!.toFixed(2) : "new"}
      </td>
      <td className="px-2 py-2 tabular-nums">
        {partyName(rating.biggestMiss.party)} {signed(rating.biggestMiss.error)}
      </td>
      <td className="px-2 py-2 text-right tabular-nums">
        {signed(rating.rightBlocError)} / {signed(rating.leftBlocError)}
      </td>
      <td className="whitespace-nowrap px-3 py-2">
        <ColorBadge color={TIER_COLOR[classify(rating.meanAbsError)]}>{tierLabel(reliability)}</ColorBadge>
      </td>
    </tr>
  );
}

export default function Accuracy2026Section({ data }: { data: Accuracy2026 }) {
  return (
    <section className="mb-12" aria-labelledby="accuracy-2026">
      <h2
        id="accuracy-2026"
        className="mb-2 scroll-mt-20 text-xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-50"
      >
        <a href="#accuracy-2026" className="hover:underline focus-visible:underline">
          How the pollsters did in the 2026 election
        </a>
      </h2>
      <p className="mb-4 max-w-2xl text-sm text-neutral-600 dark:text-neutral-400">
        Short version: most were good, the poll-of-polls average beat almost every individual pollster, and the most
        common miss was having National too low. Each pollster&apos;s final poll before 7 November is compared with the
        official result (declared 27 November). Average error is across the seven main parties, in percentage points;
        lower is better.
      </p>

      <div
        tabIndex={0}
        role="region"
        aria-labelledby="accuracy-2026-caption"
        className="mb-2 overflow-x-auto rounded-lg border border-black/10 dark:border-white/10"
      >
        <table className="w-full min-w-[760px] text-sm">
          <caption id="accuracy-2026-caption" className="sr-only">
            Each pollster&apos;s final 2026 poll compared with the official result
          </caption>
          <thead>
            <tr className="border-b border-black/10 bg-black/[0.02] text-left text-xs uppercase tracking-wide text-neutral-500 dark:border-white/10 dark:bg-white/[0.03] dark:text-neutral-400">
              <th scope="col" className="px-3 py-2 font-medium">Pollster</th>
              <th scope="col" className="px-2 py-2 font-medium">Final poll</th>
              <th scope="col" className="px-2 py-2 text-right font-medium">Avg error 2026</th>
              <th scope="col" className="px-2 py-2 text-right font-medium">Avg error 2023</th>
              <th scope="col" className="px-2 py-2 font-medium">Biggest miss</th>
              <th scope="col" className="px-2 py-2 text-right font-medium">Right / Left bloc error</th>
              <th scope="col" className="px-3 py-2 font-medium">Rating</th>
            </tr>
          </thead>
          <tbody>
            {data.ratings.map((rating) => (
              <SummaryRow key={rating.pollster} rating={rating} />
            ))}
            {data.omitted.map((o) => {
              const reliability = getReliability(o.pollster);
              return (
                <tr key={o.pollster} className="border-b border-black/5 last:border-0 dark:border-white/5">
                  <th scope="row" className="px-3 py-2 text-left font-medium text-neutral-900 dark:text-neutral-100">
                    {o.pollster}
                  </th>
                  <td colSpan={5} className="px-2 py-2 text-xs text-neutral-500 dark:text-neutral-400">
                    Not scored: {o.reason}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">
                    <ColorBadge color={TIER_COLOR[reliability.tier]}>{tierLabel(reliability)}</ColorBadge>
                  </td>
                </tr>
              );
            })}
            {data.pollOfPolls && (
              <tr className="bg-black/[0.02] dark:bg-white/[0.03]">
                <th scope="row" className="px-3 py-2 text-left font-semibold text-neutral-900 dark:text-neutral-100">
                  This site&apos;s poll-of-polls average
                </th>
                <td className="px-2 py-2 tabular-nums text-neutral-600 dark:text-neutral-300">
                  {formatDate(data.pollOfPolls.date)}
                </td>
                <td className="px-2 py-2 text-right font-semibold tabular-nums">
                  {data.pollOfPolls.meanAbsError.toFixed(2)}
                </td>
                <td className="px-2 py-2 text-right tabular-nums text-neutral-600 dark:text-neutral-300">—</td>
                <td className="px-2 py-2 tabular-nums">
                  {partyName(data.pollOfPolls.biggestMiss.party)} {signed(data.pollOfPolls.biggestMiss.error)}
                </td>
                <td className="px-2 py-2 text-right tabular-nums text-neutral-600 dark:text-neutral-300">—</td>
                <td className="px-3 py-2" />
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mb-6 text-xs text-neutral-500 dark:text-neutral-400">
        Bloc error is the poll minus the result for National + ACT + NZ First, then for Labour + Green + Te Pāti Māori.
        A minus means the poll had that bloc too low. Final polls more than 30 days before election day aren&apos;t
        scored.
      </p>

      <h3 className="mb-2 text-sm font-semibold text-neutral-900 dark:text-neutral-50">What stands out</h3>
      <Findings data={data} />
    </section>
  );
}

import { ArrowUpRight, CreditCard, Landmark } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { Bone } from "../components/Skeleton";
import { Button, PageHeader } from "../components/ui";
import type { Revenue as RevenueData } from "../data/revenue";
import { cx, money, shortDate } from "../lib/format";
import { useAdminData } from "../lib/useAdminData";
import { useToast } from "../toast/context";

/** One unit at a time. Credits and card currency are different money and are never summed. */
type Unit = string;

interface Series {
  key: string;
  label: string;
  swatch: string;
  values: number[];
}

/** Up to three series per chart. Cobalt / gold / calm read apart for common colour-vision types; a table view is always offered. */
const SWATCHES = [
  "bg-cobalt",
  "bg-gold",
  "bg-calm",
  "bg-slate",
  "bg-ink",
  "bg-miss",
  "bg-cobalt-soft",
];

const UNIT_META: Record<
  string,
  { title: string; icon: typeof Landmark; blurb: string }
> = {
  credits: {
    title: "Credits",
    icon: Landmark,
    blurb:
      "Fees and forfeits kept by credit challenges. Bought credits are backed by money already received (card or Stellar USDC), so what they keep is real income; welcome credits are not.",
  },
};
// Naira (or another currency) members paid on Paystack for bought credits. Real money, but not income:
// members can withdraw those credits. What the platform earns from them is under Credits (fees, forfeits).
const unitMeta = (u: Unit) =>
  UNIT_META[u] ?? {
    title: `Credit sales (${u})`,
    icon: CreditCard,
    blurb:
      "Real money members paid on Paystack (card, bank transfer or USSD) for bought credits. It isn’t income: members can withdraw those credits. Paystack holds it until it settles to the company bank account. What Stake-Sync earns from credits is under Credits.",
  };

function seriesFor(unit: Unit, monthly: RevenueData["monthly"]): Series[] {
  const pick = (f: (m: RevenueData["monthly"][number]) => number) =>
    monthly.map(f);
  const raw =
    unit === "credits"
      ? [
          {
            key: "creditJoin",
            label: "Joining fees",
            values: pick((m) => m.creditJoin),
          },
          {
            key: "creditForfeit",
            label: "Share of forfeits",
            values: pick((m) => m.creditForfeit),
          },
          {
            key: "creditDuel",
            label: "1-on-1 winner fee",
            values: pick((m) => m.creditDuel ?? 0),
          },
          {
            key: "creditSponsor",
            label: "Sponsor fees",
            values: pick((m) => m.creditSponsor ?? 0),
          },
          {
            key: "creditLeave",
            label: "Early-leave fees",
            values: pick((m) => m.creditLeave ?? 0),
          },
          {
            key: "creditFreeze",
            label: "Freeze fees",
            values: pick((m) => m.creditFreeze ?? 0),
          },
          {
            key: "withdrawalFee",
            label: "Withdrawal fees",
            values: pick((m) => m.withdrawalFee ?? 0),
          },
        ]
      : [
          {
            key: `card-${unit}`,
            label: "Card sales",
            values: pick((m) => m.card[unit] ?? 0),
          },
        ];
  return raw.map((s, i) => ({ ...s, swatch: SWATCHES[i] }));
}

function niceStep(raw: number) {
  if (raw <= 0) return 1;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag;
}

function StackedBars({
  months,
  series,
  unit,
}: {
  months: string[];
  series: Series[];
  unit: Unit;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const totals = months.map((_, i) =>
    series.reduce((s, x) => s + x.values[i], 0),
  );
  const step = niceStep(Math.max(...totals) / 3);
  const top = Math.max(step * 3, step);
  return (
    <div>
      <div className="relative h-64 pl-16">
        {[3, 2, 1].map((k) => (
          <div
            key={k}
            className="absolute right-0 left-16 border-t border-line"
            style={{ bottom: `${((step * k) / top) * 100}%` }}
          >
            <span className="absolute -top-2.5 -left-16 w-14 text-right text-xs text-slate tabular">
              {money(step * k, unit, { compact: true })}
            </span>
          </div>
        ))}
        <div className="absolute right-0 bottom-0 left-16 border-t border-ink/30" />
        <ol className="relative flex h-full items-end gap-1.5 sm:gap-3">
          {months.map((m, i) => (
            <li key={m} className="relative flex h-full flex-1 items-end">
              <button
                type="button"
                aria-label={`${m}: ${money(totals[i], unit)}. ${series.map((s) => `${s.label} ${money(s.values[i], unit)}`).join(", ")}`}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                className="flex h-full w-full flex-col-reverse justify-start gap-[2px] rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt"
              >
                {series.map((s, si) => {
                  const v = s.values[i];
                  if (v <= 0) return null;
                  const isTop = series
                    .slice(si + 1)
                    .every((x) => x.values[i] <= 0);
                  return (
                    <span
                      key={s.key}
                      className={cx(
                        "block w-full transition-opacity",
                        s.swatch,
                        isTop && "rounded-t-[4px]",
                        hover !== null && hover !== i && "opacity-40",
                      )}
                      style={{ height: `${(v / top) * 100}%` }}
                    />
                  );
                })}
              </button>
              {hover === i && (
                <div
                  role="tooltip"
                  className={cx(
                    "pointer-events-none absolute bottom-full z-10 mb-2 w-56 rounded-xl bg-ink p-3 text-sm text-white shadow-lg",
                    i < 3
                      ? "left-0"
                      : i > months.length - 4
                        ? "right-0"
                        : "left-1/2 -translate-x-1/2",
                  )}
                >
                  <p className="font-semibold">{m}</p>
                  {series.map((s) => (
                    <p
                      key={s.key}
                      className="mt-1 flex items-center justify-between gap-3"
                    >
                      <span className="flex items-center gap-1.5 text-white/70">
                        <span className={cx("size-2.5 rounded-sm", s.swatch)} />
                        {s.label}
                      </span>
                      <span className="tabular">
                        {money(s.values[i], unit)}
                      </span>
                    </p>
                  ))}
                  {series.length > 1 && (
                    <p className="mt-1.5 flex justify-between border-t border-white/10 pt-1.5 font-semibold">
                      <span>Total</span>
                      <span className="tabular">{money(totals[i], unit)}</span>
                    </p>
                  )}
                </div>
              )}
            </li>
          ))}
        </ol>
      </div>
      <ol className="mt-2 flex gap-1.5 pl-16 sm:gap-3" aria-hidden>
        {months.map((m, i) => (
          <li
            key={m}
            className="flex min-w-0 flex-1 justify-center text-xs whitespace-nowrap text-slate"
          >
            <span className={cx(i % 2 === 1 && "max-sm:invisible")}>
              {m.split(" ")[0]}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function RevenueSkeleton() {
  return (
    <div role="status" aria-label="Loading revenue">
      <div className="grid gap-4 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Bone key={i} className="h-40 rounded-3xl" />
        ))}
      </div>
      <Bone className="mt-6 h-80 rounded-3xl" />
      <Bone className="mt-6 h-64 rounded-3xl" />
    </div>
  );
}

/**
 * Everything Stake-Sync earns, stream by stream: fees on every stake, the platform's share of what
 * people forfeit, organization sponsor fees, card sales of credits, and what credit challenges keep.
 * Each currency stays on its own. View only.
 */
export function Revenue() {
  const { data, error, refresh } = useAdminData<RevenueData>(
    "/admin/revenue",
    "revenue",
  );
  const toast = useToast();
  const [unit, setUnit] = useState<Unit>("credits");
  const [view, setView] = useState<"chart" | "table">("chart");
  const [filter, setFilter] = useState<Unit | "all">("all");

  useEffect(() => {
    if (error)
      toast({
        tone: "error",
        title: "Couldn’t load revenue",
        body: error,
        action: { label: "Try again", onClick: refresh },
        inbox: false,
      });
  }, [error, refresh, toast]);

  const months = useMemo(() => data?.monthly.map((m) => m.month) ?? [], [data]);
  const series = useMemo(
    () => (data ? seriesFor(unit, data.monthly) : []),
    [data, unit],
  );
  const streams = data?.streams.filter((s) => s.unit === unit) ?? [];
  const unitTotal = streams.reduce((s, x) => s + x.allTime, 0);
  const empty = series.every((s) => s.values.every((v) => v === 0));
  const recent =
    data?.recent.filter((r) => filter === "all" || r.unit === filter) ?? [];

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16">
      <PageHeader
        title="Revenue"
        intro="Everything Stake-Sync earns in credits: the 2% joining fee, the platform’s share of forfeits, sponsor, early-leave, freeze and withdrawal fees, plus card sales of credits. Each currency is counted on its own."
        actions={
          <Button variant="secondary" to="/treasury">
            Treasury <ArrowUpRight size={15} />
          </Button>
        }
      />
      {!data ? (
        error ? (
          <div className="rounded-3xl bg-surface px-5 py-12 text-center">
            <p className="font-semibold">Revenue didn’t load</p>
            <Button variant="secondary" className="mt-4" onClick={refresh}>
              Try again
            </Button>
          </div>
        ) : (
          <RevenueSkeleton />
        )
      ) : (
        <>
          {/* One card per currency. Picking one drives everything below it. */}
          <div
            role="radiogroup"
            aria-label="Currency"
            className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
          >
            {data.totals.map((t) => {
              const meta = unitMeta(t.unit);
              const Icon = meta.icon;
              const on = unit === t.unit;
              return (
                <button
                  key={t.unit}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setUnit(t.unit)}
                  className={cx(
                    "rounded-3xl p-6 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt",
                    on
                      ? "bg-ink text-white"
                      : "bg-surface ring-1 ring-line hover:ring-ink/30",
                  )}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <span
                        className={cx(
                          "grid size-8 place-items-center rounded-xl",
                          on ? "bg-white/10" : "bg-ground",
                        )}
                      >
                        <Icon size={16} />
                      </span>
                      {meta.title}
                    </span>
                    <span
                      className={cx(
                        "text-xs font-semibold",
                        on ? "text-white/70" : "text-slate",
                      )}
                    >
                      {t.unit}
                    </span>
                  </div>
                  <p className="mt-5 font-display text-4xl font-bold tabular">
                    {money(t.allTime, t.unit)}
                  </p>
                  <p
                    className={cx(
                      "mt-1 text-sm",
                      on ? "text-white/70" : "text-slate",
                    )}
                  >
                    All time ·{" "}
                    <span className="font-semibold tabular">
                      {money(t.last30, t.unit)}
                    </span>{" "}
                    in the last 30 days
                  </p>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-sm text-slate">{unitMeta(unit).blurb}</p>

          <section className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
            <div className="rounded-3xl bg-surface p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-2xl font-bold">By month</h2>
                <div
                  className="flex rounded-xl bg-ground p-1 text-sm font-semibold"
                  role="group"
                  aria-label="Show as"
                >
                  {(["chart", "table"] as const).map((v) => (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={view === v}
                      onClick={() => setView(v)}
                      className={cx(
                        "rounded-lg px-3 py-1.5 capitalize",
                        view === v
                          ? "bg-surface shadow-sm ring-1 ring-line"
                          : "text-slate hover:text-ink",
                      )}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
              {!empty && series.length > 1 && (
                <ul className="mt-3 flex flex-wrap gap-4 text-sm">
                  {series.map((s) => (
                    <li key={s.key} className="flex items-center gap-2">
                      <span className={cx("size-3 rounded-sm", s.swatch)} />
                      {s.label}
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-6">
                {empty ? (
                  <p className="rounded-2xl bg-ground px-4 py-14 text-center text-slate">
                    Nothing earned in {unit === "credits" ? "credits" : unit} in
                    the last 12 months yet.
                  </p>
                ) : view === "chart" ? (
                  <StackedBars months={months} series={series} unit={unit} />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[30rem] text-sm">
                      <thead>
                        <tr className="border-b border-line text-left text-slate">
                          <th className="py-2 font-semibold">Month</th>
                          {series.map((s) => (
                            <th
                              key={s.key}
                              className="py-2 text-right font-semibold"
                            >
                              {s.label}
                            </th>
                          ))}
                          {series.length > 1 && (
                            <th className="py-2 text-right font-semibold">
                              Total
                            </th>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {months.map((m, i) => (
                          <tr key={m} className="border-b border-line">
                            <td className="py-2">{m}</td>
                            {series.map((s) => (
                              <td
                                key={s.key}
                                className="py-2 text-right tabular"
                              >
                                {money(s.values[i], unit)}
                              </td>
                            ))}
                            {series.length > 1 && (
                              <td className="py-2 text-right font-semibold tabular">
                                {money(
                                  series.reduce((n, s) => n + s.values[i], 0),
                                  unit,
                                )}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-3xl bg-surface p-5 sm:p-6">
              <h2 className="text-2xl font-bold">Where it comes from</h2>
              <ul className="mt-4 space-y-5">
                {streams.map((s, i) => {
                  const share =
                    unitTotal > 0 ? (s.allTime / unitTotal) * 100 : 0;
                  return (
                    <li key={s.key}>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="flex items-center gap-2 font-semibold">
                          <span
                            className={cx("size-2.5 rounded-sm", SWATCHES[i])}
                          />
                          {s.label}
                        </span>
                        <span className="font-display text-lg font-semibold tabular">
                          {money(s.allTime, s.unit)}
                        </span>
                      </div>
                      <div
                        className="mt-2 h-1.5 overflow-hidden rounded-full bg-ground"
                        aria-hidden
                      >
                        <div
                          className={cx("h-full rounded-full", SWATCHES[i])}
                          style={{ width: `${share}%` }}
                        />
                      </div>
                      <p className="mt-1.5 flex justify-between gap-3 text-xs text-slate">
                        <span>{s.note}</span>
                        <span className="shrink-0 tabular">
                          {money(s.last30, s.unit)} / 30d
                        </span>
                      </p>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>

          <section className="mt-10">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-2xl font-bold">Latest</h2>
                <p className="mt-1 text-slate">
                  Joining fees, settlements, withdrawal fees and card purchases,
                  newest first.
                </p>
              </div>
              <div
                className="flex flex-wrap rounded-xl bg-ground p-1 text-sm font-semibold"
                role="group"
                aria-label="Filter by currency"
              >
                {(["all", ...data.totals.map((t) => t.unit)] as const).map(
                  (u) => (
                    <button
                      key={u}
                      type="button"
                      aria-pressed={filter === u}
                      onClick={() => setFilter(u)}
                      className={cx(
                        "rounded-lg px-3 py-1.5",
                        filter === u
                          ? "bg-surface shadow-sm ring-1 ring-line"
                          : "text-slate hover:text-ink",
                      )}
                    >
                      {u === "all" ? "All" : u}
                    </button>
                  ),
                )}
              </div>
            </div>
            {recent.length === 0 ? (
              <p className="mt-4 rounded-3xl bg-surface px-4 py-12 text-center text-slate">
                Nothing here yet.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-line overflow-hidden rounded-3xl bg-surface">
                {recent.map((r, i) => (
                  <li
                    key={`${r.kind}-${r.at}-${i}`}
                    className="grid grid-cols-[1fr_auto] items-center gap-x-6 px-5 py-4"
                  >
                    <div className="min-w-0">
                      {r.href ? (
                        <Link
                          to={r.href}
                          className="font-semibold hover:underline"
                        >
                          {r.title}
                        </Link>
                      ) : (
                        <p className="font-semibold">{r.title}</p>
                      )}
                      <p className="text-sm text-slate">
                        {r.kind}
                        {r.at && ` · ${shortDate(r.at)}`}
                      </p>
                    </div>
                    <p className="text-right">
                      <span className="font-display text-lg font-semibold tabular">
                        {money(r.amount, r.unit)}
                      </span>
                      <span className="block text-xs text-slate">{r.unit}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

"use client";
import axios from "axios";
import { useState, useEffect } from "react";
import { yahooFinance } from "./api/yahoo-finance/lib";

// types
interface StockQuote {
  symbol?: string;
  regularMarketPrice?: number | null;
  regularMarketChange?: number | null;
  regularMarketChangePercent?: number | null;
  marketCap?: number | null;
  regularMarketVolume?: number | null;
}

interface StockExtras {
  rsi: number | null;
  revCagr3yr: number | null;
}

interface StockData {
  id: string;
  rank: number;
  ticker: string;
  name: string;
  mentions: string;
  upvotes: string;
  rank_24h_ago: string;
  mentions_24h_ago: string;
}

interface DataType {
  count: number;
  pages: number;
  current_page: number;
  results: StockData[];
}

// calculations
const computeRSI = (rows: { close: number }[], period = 14): number | null => {
  if (rows.length < period + 1) return null;
  const changes = rows.slice(1).map((r, i) => r.close - rows[i].close);
  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 0; i < period; i++) {
    if (changes[i] > 0) avgGain += changes[i];
    else avgLoss += Math.abs(changes[i]);
  }
  avgGain /= period;
  avgLoss /= period;
  for (let i = period; i < changes.length; i++) {
    const gain = Math.max(changes[i], 0);
    const loss = Math.abs(Math.min(changes[i], 0));
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
  }
  if (avgLoss === 0) return 100;
  return 100 - 100 / (1 + avgGain / avgLoss);
};

const computeRevCAGR = (
  rows: { totalRevenue?: number | null; periodType?: string }[],
): number | null => {
  const annual = rows.filter(
    (r) => r.periodType === "12M" && r.totalRevenue != null,
  );
  if (annual.length < 2) return null;
  const latest = annual[annual.length - 1].totalRevenue!;
  const base = annual[Math.max(0, annual.length - 4)].totalRevenue!;
  const years = Math.min(annual.length - 1, 3);
  if (base <= 0 || years === 0) return null;
  return (latest / base) ** (1 / years) - 1;
};

// formatting
const fmt = (n: number | undefined | null, decimals = 2) => {
  if (n == null) return "—";
  return n.toLocaleString("en-US", { maximumFractionDigits: decimals });
};

const fmtMarketCap = (n: number | undefined | null) => {
  if (n == null) return "—";
  if (n >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  return `$${n.toLocaleString()}`;
};

const fmtPct = (n: number | null | undefined) => {
  if (n == null) return "—";
  return `${n >= 0 ? "+" : ""}${(n * 100).toFixed(1)}%`;
};

// tooltip
const Tip = ({ text }: { text: string }) => {
  return (
    <span className="group relative ml-1 inline-block cursor-help align-middle">
      <span className="text-xs leading-none text-black">ⓘ</span>
      <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 hidden w-56 -translate-x-1/2 rounded bg-gray-900 px-2.5 py-2 text-left text-xs font-normal normal-case leading-relaxed text-white shadow-lg group-hover:block font-heebo">
        {text}
      </span>
    </span>
  );
};

const TIPS = {
  price:
    "Last traded price during regular market hours (9:30 AM–4 PM ET). May be delayed up to 15 min.",
  change: "Dollar change vs. yesterday's closing price.",
  changePct:
    "Percentage change vs. yesterday's closing price. Most comparable across stocks at different price levels.",
  marketCap:
    "Price × shares outstanding. Large cap > $10B, mid cap $2–10B, small cap < $2B.",
  volume:
    "Shares traded today. High volume vs. average often signals news or institutional activity.",
  rsi: "Relative Strength Index (14-day). >70 = overbought, <30 = oversold, 30–70 = neutral. Computed from the last 30 daily closes.",
  revCagr3yr:
    "Revenue Compound Annual Growth Rate over the last 3 fiscal years from Yahoo Finance annual income statement data.",
  evaluateWithAi:
    "Click to evaluate all stocks with AI. Claude will analyze the data and generate a report of the top 10 picks.",
};

const rsiColor = (rsi: number | null) => {
  if (rsi == null) return "";
  if (rsi >= 70) return "text-red-600";
  if (rsi <= 30) return "text-blue-600";
  return "";
};

// component
export const HomePage = () => {
  const [data, setData] = useState<DataType | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<unknown>(null);
  const [filter, setFilter] = useState<string>("all");
  const [quotes, setQuotes] = useState<Record<string, StockQuote> | null>(null);
  const [extras, setExtras] = useState<Record<string, StockExtras> | null>(
    null,
  );

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const response = await axios.get(
          `/api/stocks?filter=${encodeURIComponent(filter)}`,
          { params: { _limit: 30 } },
        );
        setData(response.data);
        setQuotes(null);
        setExtras(null);
      } catch (err) {
        setError(err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [filter]);

  const [aiReport, setAiReport] = useState<{
    status: "idle" | "loading" | "done" | "error";
    text: string;
  }>({ status: "idle", text: "" });

  const saveAsPdf = () => {
    const html = aiReport.text
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/^- /gm, "• ")
      .split("\n\n")
      .map((para) => `<p>${para.replace(/\n/g, "<br>")}</p>`)
      .join("");

    const markup = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>AI Investment Report - ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</title>
  <style>
    body { font-family: Georgia, serif; max-width: 760px; margin: 40px auto; color: #111; line-height: 1.75; font-size: 14px; }
    h1 { font-size: 1.3em; border-bottom: 2px solid #222; padding-bottom: 8px; margin-bottom: 4px; }
    .meta { color: #666; font-size: 0.8em; margin-bottom: 24px; }
    strong { color: #1a3a6b; }
    p { margin: 0.6em 0; }
    @media print { body { margin: 15mm 20mm; } }
  </style>
</head>
<body>
  <h1>AI Investment Report — Top 10 Picks</h1>
  <p class="meta">Generated ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</p>
  ${html}
  <script>window.onload = () => window.print();</script>
</body>
</html>`;
    const blob = new Blob([markup], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const win = window.open(url, "_blank");
    if (win) setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const evaluateAll = async () => {
    if (!data?.results) return;
    setAiReport({ status: "loading", text: "" });
    try {
      const stocks = data.results.map((item) => ({
        ticker: item.ticker,
        name: item.name,
        price: quotes?.[item.ticker]?.regularMarketPrice,
        changePercent: quotes?.[item.ticker]?.regularMarketChangePercent,
        marketCap: quotes?.[item.ticker]?.marketCap,
        volume: quotes?.[item.ticker]?.regularMarketVolume,
        rsi: extras?.[item.ticker]?.rsi,
        revCagr3yr: extras?.[item.ticker]?.revCagr3yr,
      }));
      const res = await fetch("/api/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stocks }),
      });
      const json = await res.json();
      if (json.error) throw new Error(json.error);
      setAiReport({ status: "done", text: json.analysis });
    } catch (err) {
      setAiReport({
        status: "error",
        text: err instanceof Error ? err.message : "Failed",
      });
    }
  };

  // Fast: single batch quote call
  useEffect(() => {
    if (!data?.results?.length) return;
    const tickers = data.results.map((s) => s.ticker);
    yahooFinance
      .quote(tickers)
      .then((results) => {
        const map: Record<string, StockQuote> = {};
        const arr = Array.isArray(results) ? results : [results];
        for (const q of arr) {
          if (q.symbol) map[q.symbol] = q as StockQuote;
        }
        setQuotes(map);
      })
      .catch(console.error);
  }, [data]);

  // Slow: per-ticker RSI + revenue CAGR, rows fill in progressively
  useEffect(() => {
    if (!data?.results?.length) return;

    const histPeriod1 = new Date();
    histPeriod1.setDate(histPeriod1.getDate() - 45); // ~30 trading days for stable 14-period RSI

    const revPeriod1 = new Date();
    revPeriod1.setFullYear(revPeriod1.getFullYear() - 4);

    for (const { ticker } of data.results) {
      Promise.allSettled([
        yahooFinance.historical(ticker, {
          period1: histPeriod1,
          interval: "1d",
        }),
        yahooFinance.fundamentalsTimeSeries(ticker, {
          period1: revPeriod1,
          type: "annual",
          module: "financials",
        }),
      ]).then(([histResult, revResult]) => {
        const rsi =
          histResult.status === "fulfilled"
            ? computeRSI(histResult.value as { close: number }[])
            : null;

        const revCagr3yr =
          revResult.status === "fulfilled"
            ? computeRevCAGR(
                revResult.value as {
                  totalRevenue?: number | null;
                  periodType?: string;
                }[],
              )
            : null;

        setExtras((prev) => ({
          ...(prev ?? {}),
          [ticker]: { rsi, revCagr3yr },
        }));
      });
    }
  }, [data]);

  return (
    <div className="flex flex-col flex-1 font-sans px-8 py-4">
      <h1 className="text-2xl font-bold mb-4">Stocks Rating Page</h1>
      <div className="flex gap-4 mb-4">
        <button
          onClick={() => setFilter("all")}
          className={filter === "all" ? "underline decoration-orange-600" : ""}
        >
          All
        </button>
        <button
          onClick={() => setFilter("all-stocks")}
          className={
            filter === "all-stocks" ? "underline decoration-orange-600" : ""
          }
        >
          Stocks
        </button>
        <button
          onClick={() => setFilter("all-crypto")}
          className={
            filter === "all-crypto" ? "underline decoration-orange-600" : ""
          }
        >
          Crypto
        </button>
      </div>
      {filter === "all-stocks" && (
        <>
          <div className="flex items-center gap-4 mb-4">
            <button
              onClick={evaluateAll}
              disabled={loading || aiReport.status === "loading"}
              className={`px-4 py-2 rounded text-sm font-medium border ${
                aiReport.status === "loading"
                  ? "cursor-not-allowed"
                  : "border-black text-black hover:border-orange-600"
              }`}
            >
              {aiReport.status === "loading"
                ? "Evaluating all stocks…"
                : aiReport.status === "done"
                  ? "Re-evaluate with AI"
                  : "Evaluate with AI"}{" "}
              <Tip text={TIPS.evaluateWithAi} />
            </button>
            {aiReport.status === "loading" && (
              <span className="text-xs">
                Claude is researching all 30 stocks and selecting the top 10…
              </span>
            )}
          </div>
          {aiReport.status === "done" && (
            <div className="mb-6 rounded-lg border border-blue-200 bg-blue-50 px-5 py-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-blue-800">
                  AI Investment Report — Top 10 picks
                </h2>
                <button
                  onClick={saveAsPdf}
                  className="text-xs px-3 py-1 rounded border border-blue-400 text-blue-700 hover:text-blue-100"
                >
                  Save as PDF
                </button>
              </div>
              <p className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">
                {aiReport.text}
              </p>
            </div>
          )}
        </>
      )}
      {aiReport.status === "error" && (
        <div className="mb-4 rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Error: {aiReport.text}
        </div>
      )}

      {loading ? (
        <p>Loading...</p>
      ) : error ? (
        <p className="text-red-500">Error loading stocks.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b">
              <th className="py-2 pr-4">Rank</th>
              <th className="py-2 pr-4">Ticker</th>
              <th className="py-2 pr-4">Name</th>
              <th className="py-2 pr-4">Mentions</th>
              <th className="py-2 pr-4 text-right">
                Price <Tip text={TIPS.price} />
              </th>
              <th className="py-2 pr-4 text-right">
                Change <Tip text={TIPS.change} />
              </th>
              <th className="py-2 pr-4 text-right">
                % Change <Tip text={TIPS.changePct} />
              </th>
              <th className="py-2 pr-4 text-right">
                Market Cap <Tip text={TIPS.marketCap} />
              </th>
              <th className="py-2 pr-4 text-right">
                Volume <Tip text={TIPS.volume} />
              </th>
              <th className="py-2 pr-4 text-right">
                RSI (14) <Tip text={TIPS.rsi} />
              </th>
              <th className="py-2 text-right">
                Rev CAGR 3yr <Tip text={TIPS.revCagr3yr} />
              </th>
            </tr>
          </thead>
          <tbody>
            {data?.results.map((item) => {
              const q = quotes?.[item.ticker];
              const ex = extras?.[item.ticker];
              const quotePending = quotes === null;
              const extraPending =
                extras === null || !(item.ticker in (extras ?? {}));
              const change = q?.regularMarketChange;
              const changePct = q?.regularMarketChangePercent;
              const changeColor =
                change == null
                  ? ""
                  : change >= 0
                    ? "text-green-600"
                    : "text-red-500";
              return (
                <tr
                  key={`${item.ticker}-${item.name}`}
                  className="border-b hover:bg-[#cfcbc8]"
                >
                  <td className="py-2 px-4">{item.rank}</td>
                  <td className="py-2 pr-4 font-mono font-semibold">
                    {item.ticker}
                  </td>
                  <td className="py-2 pr-4">{item.name}</td>
                  <td className="py-2 pr-4">{item.mentions}</td>
                  <td className="py-2 pr-4 text-right font-mono">
                    {quotePending
                      ? "…"
                      : q?.regularMarketPrice != null
                        ? `$${fmt(q.regularMarketPrice)}`
                        : "—"}
                  </td>
                  <td
                    className={`py-2 pr-4 text-right font-mono ${changeColor}`}
                  >
                    {quotePending
                      ? "…"
                      : change != null
                        ? `${change >= 0 ? "+" : ""}${fmt(change)}`
                        : "—"}
                  </td>
                  <td
                    className={`py-2 pr-4 text-right font-mono ${changeColor}`}
                  >
                    {quotePending
                      ? "…"
                      : changePct != null
                        ? `${changePct >= 0 ? "+" : ""}${fmt(changePct)}%`
                        : "—"}
                  </td>
                  <td className="py-2 pr-4 text-right font-mono">
                    {quotePending ? "…" : fmtMarketCap(q?.marketCap)}
                  </td>
                  <td className="py-2 pr-4 text-right font-mono">
                    {quotePending
                      ? "…"
                      : q?.regularMarketVolume != null
                        ? fmt(q.regularMarketVolume, 0)
                        : "—"}
                  </td>
                  <td
                    className={`py-2 pr-4 text-right font-mono ${rsiColor(ex?.rsi ?? null)}`}
                  >
                    {extraPending
                      ? "…"
                      : ex?.rsi != null
                        ? fmt(ex.rsi, 1)
                        : "—"}
                  </td>
                  <td className="py-2 px-3 text-right font-mono">
                    {extraPending ? "…" : fmtPct(ex?.revCagr3yr)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
};

export default HomePage;

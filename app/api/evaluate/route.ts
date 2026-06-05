import { NextRequest } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

interface StockInput {
  ticker: string;
  name: string;
  price?: number | null;
  changePercent?: number | null;
  marketCap?: number | null;
  volume?: number | null;
  rsi?: number | null;
  revCagr3yr?: number | null;
}

interface EvaluateAllRequest {
  stocks: StockInput[];
}

function fmtCap(n: number | null | undefined): string {
  if (n == null) return "—";
  if (n >= 1e12) return `${(n / 1e12).toFixed(1)}T`;
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  return `${(n / 1e6).toFixed(0)}M`;
}

export const POST = async (request: NextRequest) => {
  const body: EvaluateAllRequest = await request.json();
  const { stocks } = body;

  const header = ["#", "Ticker", "Name", "Price", "Chg%", "MktCap", "RSI", "RevCAGR3yr"].join("\t");
  const rows = stocks.map((s, i) => [
    i + 1,
    s.ticker,
    s.name.substring(0, 28),
    s.price != null ? `$${s.price.toFixed(2)}` : "—",
    s.changePercent != null ? `${s.changePercent >= 0 ? "+" : ""}${s.changePercent.toFixed(1)}%` : "—",
    fmtCap(s.marketCap),
    s.rsi != null ? `${s.rsi.toFixed(1)}${s.rsi >= 70 ? "⚠" : s.rsi <= 30 ? "↓" : ""}` : "—",
    s.revCagr3yr != null ? `${(s.revCagr3yr * 100).toFixed(1)}%` : "—",
  ].join("\t"));

  const table = [header, ...rows].join("\n");

  const prompt = `You are a financial analyst helping a retail investor. Below are 30 stocks currently trending on Reddit, with key metrics.

${table}

Your task:
1. Use web_search to look up recent news, latest earnings, and analyst sentiment for the most promising tickers (focus on those with positive CAGR, reasonable RSI, and strong catalysts).
2. Select the TOP 10 best investment opportunities. Discard the other 20.
3. For the top 10, write in this exact format for each:

**#N. TICKER — Company Name** | Verdict: [Strong Buy / Buy / Watch]
- **Growth:** [2 sentences on growth trajectory and upcoming catalysts]
- **Risk:** [1 sentence on the main risk]

4. After the top 10, add a short paragraph (2–3 sentences) explaining the common reasons the other 20 were excluded.

Be specific and data-driven. Total response under 700 words.`;

  const userMessage: Anthropic.MessageParam = {
    role: "user",
    content: prompt,
  };

  const currentMessages: Anthropic.MessageParam[] = [userMessage];

  try {
    const createParams = {
      model: "claude-opus-4-8" as const,
      max_tokens: 4096,
      tools: [{ type: "web_search_20260209" as const, name: "web_search" as const }],
      messages: currentMessages,
    };

    let response = await client.messages.create(createParams);
    let continuations = 0;

    while (response.stop_reason === "pause_turn" && continuations < 5) {
      currentMessages.push({ role: "assistant", content: response.content });
      response = await client.messages.create({ ...createParams, messages: currentMessages });
      continuations++;
    }

    const analysis =
      response.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("\n") || "Analysis unavailable.";

    return Response.json({ analysis });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return Response.json({ error: message }, { status: 500 });
  }
};

// Helper code to relay requests from client
"use client";

import React from "react";
// import { EJSON } from "bson"; needs topLevelAwait
import type YahooFinance from "yahoo-finance2";
import type { ParametersOverloaded, ReturnTypeOverloaded } from "./tsHelpers";

type YF = InstanceType<typeof YahooFinance>;

type CallableModuleNames = {
  [K in keyof YF]: YF[K] extends (...args: unknown[]) => unknown ? K : never;
}[keyof YF];

export type ModuleNames = Extract<
  CallableModuleNames,
  | "autoc"
  | "chart"
  | "historical"
  | "insights"
  | "quote"
  | "quoteSummary"
  | "fundamentalsTimeSeries"
  | "recommendationsBySymbol"
  | "search"
  | "trendingSymbols"
  | "dailyGainers"
  | "screener"
  | "quoteCombine"
>;

type ModuleFn<M extends ModuleNames> = Extract<
  YF[M],
  (...args: unknown[]) => unknown
>;

type ModuleArgs<M extends ModuleNames> = ParametersOverloaded<ModuleFn<M>>;

type ModuleResult<M extends ModuleNames> = Awaited<
  ReturnTypeOverloaded<ModuleFn<M>, ModuleArgs<M>>
>;

async function yahooFinanceExec<M extends ModuleNames>(
  moduleName: M,
  ...args: ModuleArgs<M>
): Promise<ModuleResult<M>> {
  const params = new URLSearchParams({
    moduleName,
    args: JSON.stringify(args),
  });

  const response = await fetch("/api/yahoo-finance?" + params.toString());

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }

  const result = await response.json();

  if (result.$error) {
    const e = result.$error as Error;
    const error = new Error(
      e.message,
      e.cause ? { cause: e.cause } : undefined,
    );

    error.name = e.name;
    error.stack = e.stack;

    throw error;
  }

  const { EJSON } = await import("bson");

  return EJSON.deserialize(result) as ModuleResult<M>;
}

// Lets us call, e.g. yahooFinance.quote("TSLA")
export const yahooFinance = new Proxy({} as YF, {
  get(_target, name) {
    return (...args: unknown[]) =>
      yahooFinanceExec(
        String(name) as ModuleNames,
        ...(args as ModuleArgs<ModuleNames>),
      );
  },
});

export function useYahooFinance<M extends ModuleNames>(
  moduleName: M,
  ...args: ModuleArgs<M>
): ModuleResult<M> | null | "loading" | Error {
  const [result, setResult] = React.useState<
    ModuleResult<M> | null | "loading" | Error
  >("loading");

  const stringifiedArgs = JSON.stringify(args);

  React.useEffect(() => {
    yahooFinanceExec(moduleName, ...args)
      .then((result) => setResult(result as ModuleResult<M>))
      .catch((error: Error) => setResult(error));

    // args is intentionally represented by stringifiedArgs to avoid rerender loops
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moduleName, stringifiedArgs]);

  return result;
}

import { NextRequest } from "next/server";
import YahooFinance from "yahoo-finance2";
import { EJSON } from "bson";
import type { ModuleNames } from "./lib";

const yahooFinance = new YahooFinance();

export const GET = async (request: NextRequest) => {
  const nextUrl = request.nextUrl;
  const searchParams = nextUrl.searchParams;
  const moduleName = searchParams.get("moduleName");
  const args = searchParams.get("args");

  if (!moduleName) throw new Error("No moduleName param given");

  if (!(moduleName in yahooFinance))
    throw new Error("No such moduleName: " + moduleName);

  if (!args) throw new Error("No args param given");

  const _moduleName = moduleName as ModuleNames;
  const _args = JSON.parse(args) as Parameters<
    (typeof yahooFinance)[typeof _moduleName]
  >;

  try {
    const result = await yahooFinance[_moduleName](..._args);
    // Since JSON doesn't support Dates
    return Response.json(EJSON.serialize(result));
  } catch (error) {
    if (error instanceof Error)
      return Response.json({
        $error: {
          message: error.message,
          name: error.name,
          stack: error.stack,
          cause: error.cause,
        },
      });
  }
};

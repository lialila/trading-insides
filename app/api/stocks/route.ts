import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const filter = searchParams.get("filter") ?? "all";
  const limit = Number(searchParams.get("_limit")) || undefined;

  const res = await fetch(
    `https://apewisdom.io/api/v1.0/filter/${encodeURIComponent(filter)}`,
  );

  if (!res.ok) {
    return NextResponse.json(
      { error: "Upstream error" },
      { status: res.status },
    );
  }

  const data = await res.json();
  if (limit && Array.isArray(data.results)) {
    data.results = data.results.slice(0, limit);
  }
  return NextResponse.json(data);
}

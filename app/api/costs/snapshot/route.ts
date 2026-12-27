import { NextResponse } from "next/server";
import { checkBearerAuth } from "@/lib/auth";
import { pushCostSnapshot, type DailyCostSnapshot } from "@/lib/redis";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  // Fail-closed when WHITEBOX_PUSH_TOKEN is unset
  const authResult = checkBearerAuth(req, "WHITEBOX_PUSH_TOKEN");
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  const body = await req.json() as Partial<DailyCostSnapshot>;
  const { date, totalSpend, byAgent } = body;

  if (!date || totalSpend === undefined || !byAgent) {
    return NextResponse.json({ error: "date, totalSpend, and byAgent required" }, { status: 400 });
  }

  await pushCostSnapshot({ date, totalSpend, byAgent });
  return NextResponse.json({ ok: true, date });
}

import { NextResponse } from "next/server";
import { writeHeartbeat, removeHeartbeat, getAllHeartbeats, setAgentLastTask, pushSessionHistory, type Heartbeat } from "@/lib/redis";
import { writeDailyCostSnapshot } from "@/lib/costs";
import { checkBearerAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  // Auth: shared secret (fail-closed when HEARTBEAT_SECRET is unset)
  const authResult = checkBearerAuth(req, "HEARTBEAT_SECRET");
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  const body = await req.json();
  const { agentType, status, task, project, issueNumber, issueRepo, startedAt: bodyStartedAt, inputTokens, outputTokens, costUsd } = body as {
    agentType?: string;
    status?: string;
    task?: string;
    project?: string;
    issueNumber?: number;
    issueRepo?: string;
    startedAt?: string;
    inputTokens?: number;
    outputTokens?: number;
    costUsd?: number;
  };

  if (!agentType || !status) {
    return NextResponse.json({ error: "agentType and status required" }, { status: 400 });
  }

  if (status === "completed") {
    const completedAt = new Date().toISOString();
    const startedAt = bodyStartedAt ?? completedAt;
    const durationMs = new Date(completedAt).getTime() - new Date(startedAt).getTime();
    const [ok] = await Promise.all([
      removeHeartbeat(agentType),
      setAgentLastTask(agentType, {
        task: task ?? "",
        project: project ?? "",
        issueNumber: issueNumber ?? undefined,
        issueRepo: issueRepo ?? undefined,
        completedAt,
      }),
      pushSessionHistory({
        agentType,
        task: task ?? "",
        project: project ?? "",
        startedAt,
        completedAt,
        durationMs,
        issueNumber: issueNumber ?? undefined,
        issueRepo: issueRepo ?? undefined,
        inputTokens: inputTokens ?? undefined,
        outputTokens: outputTokens ?? undefined,
        costUsd: costUsd ?? undefined,
      }),
    ]);
    // Fire-and-forget — snapshot the current costs.json into Redis history
    writeDailyCostSnapshot();
    return NextResponse.json({ ok, agentType, status });
  }

  const now = new Date().toISOString();
  const heartbeat: Heartbeat = {
    agentType,
    status: status as Heartbeat["status"],
    task: task ?? "",
    project: project ?? "",
    startedAt: status === "started" ? now : body.startedAt ?? now,
    lastPing: now,
  };

  const ok = await writeHeartbeat(agentType, heartbeat);
  return NextResponse.json({ ok, agentType, status });
}

export async function GET() {
  const heartbeats = await getAllHeartbeats();
  return NextResponse.json({ heartbeats, updatedAt: new Date().toISOString() });
}

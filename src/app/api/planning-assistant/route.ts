import { NextResponse } from "next/server";
import { z } from "zod";
import { draftReference } from "@/app/reports/actions/action-data";
import { planningAccess, planningReply } from "@/app/reports/actions/planning-data";
import { planningTask } from "@/domain/ai-assistant/planning-requests";
import { createClient } from "@/lib/supabase/server";

const input = draftReference.extend({ question: z.string().trim().min(2).max(500) }).strict();

function response(value: PlanningReplyOrError, status = 200) {
  return NextResponse.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
}

type PlanningReplyOrError = z.infer<typeof planningReply> | { error: string };

export async function POST(request: Request) {
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return response({ error: "Choose a finding and enter a planning question." }, 400);
  const supabase = await createClient();
  const { data: { user }, error: signInError } = await supabase.auth.getUser();
  if (signInError || !user) return response({ error: "Sign in required." }, 401);

  const { tenant, snapshot, finding, question } = parsed.data;
  const task = planningTask(question);
  const { data, error } = await supabase.rpc("sweep_read_rsu_planning_assistant", {
    p_tenant: tenant, p_snapshot: snapshot, p_finding: finding, p_task: task ?? "CHECK_ACCESS",
  });
  if (error) return response({ error: "The planning assistant is temporarily unavailable." }, 503);
  if (data === null) return response({ error: "Planning access is unavailable for this finding." }, 403);
  if (!task && planningAccess.safeParse(data).success) return response({ kind: "UNSUPPORTED" });

  const result = planningReply.safeParse(data);
  if (!result.success || (result.data.kind !== task && !(task === "DRAFT" && result.data.kind === "NO_SOURCE"))) {
    return response({ error: "The planning assistant is temporarily unavailable." }, 503);
  }
  return response(result.data);
}

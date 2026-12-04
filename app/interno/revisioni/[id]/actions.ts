"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireReviewer } from "@/lib/review/auth";
import { decideReviewCase } from "@/lib/review/repository";

export type DecisionFeedback = {
  kind: "saved" | "invalid" | "error";
  message: string;
} | null;

const identifiers = z.object({
  id: z.int32().positive(),
  expectedDecisionId: z.int32().positive().nullable(),
});

export async function saveDecision(
  id: number,
  expectedDecisionId: number | null,
  _: DecisionFeedback,
  formData: FormData,
): Promise<DecisionFeedback> {
  const reviewer = await requireReviewer();
  const target = identifiers.safeParse({ id, expectedDecisionId });
  const action = z
    .enum(["confirmed", "readmitted"])
    .safeParse(formData.get("azione"));
  const reason = z
    .string()
    .trim()
    .min(1)
    .safeParse(formData.get("motivazione"));
  if (!target.success || !action.success)
    return { kind: "error", message: "La decisione richiesta non è valida." };
  if (!reason.success)
    return {
      kind: "invalid",
      message: "Inserisci la motivazione della decisione.",
    };

  const result = await decideReviewCase({
    ...target.data,
    action: action.data,
    reason: reason.data,
    reviewer,
  });
  if (result === "not_found")
    return { kind: "error", message: "Il caso non è più disponibile." };
  revalidatePath(`/interno/revisioni/${id}`);
  revalidatePath("/interno/revisioni");
  if (result === "conflict")
    return {
      kind: "error",
      message:
        "La decisione è cambiata nel frattempo. Controlla la cronologia aggiornata prima di proseguire.",
    };
  return { kind: "saved", message: "Decisione registrata nella cronologia." };
}

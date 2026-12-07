"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { requireReviewer } from "@/lib/review/auth";
import { decideReviewCase } from "@/lib/review/repository";

export type DecisionFeedback = {
  kind: "saved" | "invalid" | "error";
  message: string;
} | null;

export async function saveDecision(
  id: number,
  expectedDecisionId: number | null,
  _: DecisionFeedback,
  formData: FormData,
): Promise<DecisionFeedback> {
  const reviewer = await requireReviewer();
  let result: Awaited<ReturnType<typeof decideReviewCase>>;
  try {
    result = await decideReviewCase({
      id,
      expectedDecisionId,
      action: formData.get("azione"),
      reason: formData.get("motivazione"),
      reviewer,
    });
  } catch (error) {
    if (!(error instanceof ZodError)) throw error;
    if (error.issues.every((issue) => issue.path[0] === "reason"))
      return {
        kind: "invalid",
        message: "Inserisci la motivazione della decisione.",
      };
    return { kind: "error", message: "La decisione richiesta non è valida." };
  }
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

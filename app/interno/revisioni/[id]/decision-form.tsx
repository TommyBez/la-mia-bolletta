"use client";

import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Textarea } from "@ui-sdk/react/textarea";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { canApplyDecision, type ReviewStatus } from "@/lib/review/status";
import type { DecisionFeedback } from "./actions";

type Props = {
  status: ReviewStatus;
  hasOtherExclusions: boolean;
  decisionAction: (
    previous: DecisionFeedback,
    data: FormData,
  ) => Promise<DecisionFeedback>;
};

export function DecisionForm({
  status,
  hasOtherExclusions,
  decisionAction,
}: Props) {
  const [reason, setReason] = useState("");
  const [feedback, submit, pending] = useActionState(
    async (previous: DecisionFeedback, data: FormData) => {
      const result = await decisionAction(previous, data);
      if (result?.kind === "saved") setReason("");
      return result;
    },
    null,
  );
  return (
    <form action={submit} className="space-y-4">
      <Field
        name="motivazione"
        invalid={feedback?.kind === "invalid" || undefined}
      >
        <FieldLabel className="mb-1.5 block text-sm font-medium">
          Motivazione
        </FieldLabel>
        <Textarea
          required
          rows={3}
          value={reason}
          onValueChange={setReason}
          aria-describedby={
            feedback?.kind === "invalid" ? "decision-feedback" : undefined
          }
          className="block min-h-24 w-full resize-y rounded-lg border border-stone-400 bg-white px-3 py-2 text-sm outline-teal-800"
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        {canApplyDecision(status, "confirmed") && (
          <Button
            type="submit"
            name="azione"
            value="confirmed"
            variant="outline"
            disabled={pending}
            className="h-10 border-stone-400 px-4"
            data-agent-confirm="Conferma l’esclusione per questo motivo"
          >
            {status === "readmitted"
              ? "Ripristina l’esclusione"
              : "Conferma esclusione"}
          </Button>
        )}
        {canApplyDecision(status, "readmitted") && (
          <Button
            type="submit"
            name="azione"
            value="readmitted"
            disabled={pending}
            className="h-10 bg-teal-900 px-4 text-white hover:bg-teal-800"
            data-agent-confirm="Rimuove questo motivo di esclusione"
          >
            {hasOtherExclusions
              ? "Rimuovi questa esclusione"
              : "Riammetti offerta"}
          </Button>
        )}
      </div>
      <p
        id="decision-feedback"
        aria-live="polite"
        className={`empty:hidden text-sm ${feedback?.kind === "saved" ? "text-teal-900" : "text-red-800"}`}
      >
        {pending ? "Salvataggio…" : feedback?.message}
      </p>
    </form>
  );
}

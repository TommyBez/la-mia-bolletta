"use client";

import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field";
import {
  PasswordInput,
  PasswordInputControl,
} from "@ui-sdk/react/password-input";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";

export function LoginForm({
  signInAction,
}: {
  signInAction: (
    previousError: string | null,
    formData: FormData,
  ) => Promise<string>;
}) {
  const [error, submit, pending] = useActionState(signInAction, null);

  return (
    <form action={submit} className="grid gap-5">
      <Field name="token" invalid={Boolean(error)} className="grid gap-2">
        <FieldLabel className="text-sm font-medium">
          Chiave di accesso
        </FieldLabel>
        <PasswordInput name="token" required>
          <PasswordInputControl className="h-11 w-full rounded-md border border-neutral-500 bg-background px-3 text-base outline-offset-2 focus-visible:outline-2" />
        </PasswordInput>
        {error && (
          <FieldError
            match
            aria-live="polite"
            className="text-sm text-destructive"
          >
            {error}
          </FieldError>
        )}
      </Field>
      <Button
        type="submit"
        size="lg"
        className="h-11 bg-teal-900 text-white hover:bg-teal-800"
        disabled={pending}
      >
        {pending ? "Accesso in corso…" : "Accedi"}
      </Button>
    </form>
  );
}

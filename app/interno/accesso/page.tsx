import { Layers } from "lucide-react";
import type { Metadata } from "next";
import { signInReviewer } from "./actions";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Accesso operatori · La mia bolletta",
  robots: { index: false, follow: false },
};

export default function ReviewerLoginPage() {
  return (
    <main
      lang="it"
      className="mx-auto flex min-h-svh w-full max-w-sm flex-col justify-center gap-7 px-5 py-12 font-[family-name:var(--font-geist-sans)]"
    >
      <div className="flex items-center gap-2.5 font-semibold tracking-tight">
        <span className="grid size-8 place-items-center rounded-lg bg-teal-900 text-white">
          <Layers size={18} aria-hidden="true" />
        </span>
        La mia bolletta
      </div>
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">
          Accesso operatori
        </h1>
        <p className="text-sm text-muted-foreground">
          Accedi per esaminare le offerte escluse dal catalogo.
        </p>
      </div>
      <LoginForm signInAction={signInReviewer} />
    </main>
  );
}

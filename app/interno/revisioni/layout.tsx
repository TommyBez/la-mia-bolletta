import { Layers, LogOut } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { signOutReviewer } from "@/app/interno/accesso/actions";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Revisione offerte · La mia bolletta",
  description: "Area interna per la revisione delle esclusioni dal catalogo.",
  robots: { index: false, follow: false },
};

export default function ReviewLayout({ children }: { children: ReactNode }) {
  return (
    <div
      lang="it"
      className="min-h-screen bg-stone-50 font-[family-name:var(--font-geist-sans)] text-stone-950"
    >
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link
            href="/interno/revisioni"
            className="flex items-center gap-2.5 rounded-sm font-semibold tracking-tight focus-visible:outline-2"
          >
            <span className="grid size-8 place-items-center rounded-lg bg-teal-900 text-white">
              <Layers size={18} aria-hidden="true" />
            </span>
            La mia bolletta
            <span className="ml-1 hidden border-l border-stone-300 pl-3 text-sm font-normal text-stone-600 sm:inline">
              Area interna
            </span>
          </Link>
          <form action={signOutReviewer}>
            <Button type="submit" variant="ghost">
              <LogOut aria-hidden="true" /> Esci
            </Button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-9 sm:px-8 sm:py-12">
        {children}
      </main>
    </div>
  );
}

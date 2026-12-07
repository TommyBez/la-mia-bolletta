import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@ui-sdk/react/collapsible";
import { ArrowLeft, ChevronDown, ExternalLink } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { requireReviewer } from "@/lib/review/auth";
import { getReviewCase, type ReviewCaseDetail } from "@/lib/review/repository";
import { catalogDate, ReviewBadge } from "../presentation";
import { saveDecision } from "./actions";
import { DecisionForm } from "./decision-form";

type Props = { params: Promise<{ id: string }> };

const catalogStates = {
  excluded: "Esclusa",
  admitted: "Ammessa",
  pending: "In attesa dei controlli",
} as const;
const decisionTime = new Intl.DateTimeFormat("it-IT", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Rome",
});

export default function DetailPage({ params }: Props) {
  return (
    <>
      <Link
        href="/interno/revisioni"
        className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-stone-700 underline-offset-2 hover:underline"
      >
        <ArrowLeft size={16} aria-hidden="true" /> Elenco esclusioni
      </Link>
      <Suspense
        fallback={
          <p className="text-sm text-stone-600">Caricamento del caso…</p>
        }
      >
        <CaseDetails params={params} />
      </Suspense>
    </>
  );
}

async function CaseDetails({ params }: Props) {
  await requireReviewer();
  const id = z
    .int32()
    .positive()
    .safeParse(Number((await params).id));
  if (!id.success) notFound();
  const item = await getReviewCase(id.data);
  if (!item) notFound();
  return (
    <>
      <div className="mb-7">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-stone-600">
          <ReviewBadge status={item.status} />
          <span>Caso {item.id}</span>
        </div>
        <h1 className="break-words text-3xl font-semibold tracking-tight sm:text-4xl">
          {item.name}
        </h1>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-5">
          <section
            aria-labelledby="origin-title"
            className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6"
          >
            <h2
              id="origin-title"
              className="text-xl font-semibold tracking-tight"
            >
              Motivo dell’esclusione
            </h2>
            <p className="mt-4 whitespace-pre-wrap break-words leading-relaxed">
              {item.reason}
            </p>
            {item.evidence && (
              <blockquote className="mt-4 whitespace-pre-wrap break-words border-l-2 border-teal-800 bg-teal-50/60 px-4 py-3 text-sm leading-relaxed">
                «{item.evidence}»
              </blockquote>
            )}
            {item.path && (
              <p className="mt-3 text-xs leading-relaxed text-stone-600">
                Campo XML{" "}
                <code className="break-all font-mono">{item.path}</code>
              </p>
            )}
            <OriginalFields item={item} />
          </section>
          <section
            aria-labelledby="decision-title"
            className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6"
          >
            <h2
              id="decision-title"
              className="mb-4 text-xl font-semibold tracking-tight"
            >
              Decisione del revisore
            </h2>
            {item.otherBlockingCases > 0 && (
              <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
                {item.otherBlockingCases === 1
                  ? "Un altro motivo di esclusione rimane attivo per questa offerta."
                  : `Altri ${item.otherBlockingCases} motivi di esclusione rimangono attivi per questa offerta.`}
              </p>
            )}
            <DecisionForm
              status={item.status}
              hasOtherExclusions={item.otherBlockingCases > 0}
              decisionAction={saveDecision.bind(
                null,
                item.id,
                item.lastDecisionId,
              )}
            />
          </section>
        </div>
        <div className="min-w-0 space-y-5">
          <section
            aria-labelledby="offer-title"
            className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6"
          >
            <h2 id="offer-title" className="mb-4 text-lg font-semibold">
              Offerta nel catalogo
            </h2>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-sm [&_dt]:text-stone-600">
              <dt>Stato attuale</dt>
              <dd className="font-semibold">
                {item.currentState
                  ? catalogStates[item.currentState]
                  : "Assente dall’ultima edizione"}
              </dd>
              <dt>Fornitura</dt>
              <dd>{item.fuel === "E" ? "Luce" : "Gas"}</dd>
              <dt>P. IVA venditore</dt>
              <dd>{item.vat}</dd>
              <dt>Codice offerta</dt>
              <dd className="break-all font-mono text-xs leading-5">
                {item.code}
              </dd>
              <dt>Revisione</dt>
              <dd>{item.revisionId}</dd>
              <dt>Edizione di origine</dt>
              <dd>
                <time dateTime={item.observedDay}>
                  {catalogDate(item.observedDay)}
                </time>
              </dd>
            </dl>
            <a
              href={item.xmlUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-teal-900 underline underline-offset-2"
            >
              XML del Portale Offerte{" "}
              <ExternalLink size={14} aria-hidden="true" />
            </a>
          </section>
          <section
            aria-labelledby="history-title"
            className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6"
          >
            <h2 id="history-title" className="mb-5 text-lg font-semibold">
              Cronologia
            </h2>
            <ol className="ml-1.5 border-l border-stone-300">
              {item.decisions.map((decision) => (
                <li key={decision.id} className="relative pb-5 pl-5">
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 -left-1.5 size-2.5 rounded-full bg-teal-800 ring-4 ring-white"
                  />
                  <p className="font-semibold">
                    {decision.action === "readmitted"
                      ? "Riammissione manuale"
                      : "Esclusione confermata"}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed">
                    {decision.reason}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-stone-600">
                    {decision.reviewer} ·{" "}
                    <time dateTime={decision.decidedAt.toISOString()}>
                      {decisionTime.format(decision.decidedAt)}
                    </time>
                  </p>
                </li>
              ))}
              <li className="relative pl-5">
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 -left-1.5 size-2.5 rounded-full bg-stone-500 ring-4 ring-white"
                />
                <p className="font-semibold">Esclusione automatica</p>
                <p className="mt-1 text-xs text-stone-600">
                  Edizione del {catalogDate(item.observedDay)}
                </p>
              </li>
            </ol>
          </section>
        </div>
      </div>
    </>
  );
}

function OriginalFields({ item }: { item: ReviewCaseDetail }) {
  if (!item.sections.length) return null;
  return (
    <Collapsible className="mt-5 border-t border-stone-200 pt-4">
      <CollapsibleTrigger className="group inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-teal-900 underline-offset-2 hover:underline">
        Campi XML dell’offerta{" "}
        <ChevronDown
          size={16}
          aria-hidden="true"
          className="group-data-open:rotate-180"
        />
      </CollapsibleTrigger>
      <CollapsiblePanel className="mt-4 space-y-4">
        {item.sections.map((section) => (
          <div key={section.key}>
            <h3 className="break-all font-mono text-xs font-semibold">
              {section.key}
            </h3>
            <dl className="mt-1.5 space-y-1.5 border-l-2 border-stone-200 pl-3 text-sm">
              {Object.entries(section.fields).map(([field, value]) => (
                <div key={field}>
                  <dt className="break-all font-mono text-xs text-stone-600">
                    {field}
                  </dt>
                  <dd className="whitespace-pre-wrap break-words">
                    {typeof value === "string" ? value : JSON.stringify(value)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </CollapsiblePanel>
    </Collapsible>
  );
}

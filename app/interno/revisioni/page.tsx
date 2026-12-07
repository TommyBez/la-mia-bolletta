import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { ArrowLeft, ArrowRight, ChevronRight, Search } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { requireReviewer } from "@/lib/review/auth";
import { listReviewCases } from "@/lib/review/repository";
import {
  catalogDate,
  listUrl,
  ReviewBadge,
  type ReviewFilter,
  reviewFilters,
} from "./presentation";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function ReviewsPage({ searchParams }: Props) {
  return (
    <>
      <h1 className="mb-7 text-3xl font-semibold tracking-tight sm:text-4xl">
        Revisione esclusioni
      </h1>
      <Suspense
        fallback={
          <p className="text-sm text-stone-600">
            Caricamento delle esclusioni…
          </p>
        }
      >
        <ReviewResults searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ReviewResults({ searchParams }: Props) {
  await requireReviewer();
  const params = await searchParams;
  const status: ReviewFilter =
    typeof params.stato === "string" &&
    Object.hasOwn(reviewFilters, params.stato)
      ? (params.stato as ReviewFilter)
      : "open";
  const query = typeof params.q === "string" ? params.q.trim() : "";
  const requestedPage = Number(params.pagina);
  const { cases, page, total, pageSize } = await listReviewCases({
    status,
    query,
    page:
      Number.isSafeInteger(requestedPage) && requestedPage > 0
        ? requestedPage
        : 1,
  });
  const pages = Math.ceil(total / pageSize);
  return (
    <>
      <Form action="/interno/revisioni" className="mb-7 flex items-end gap-2">
        <input type="hidden" name="stato" value={status} />
        <Field name="q" className="w-full max-w-md">
          <FieldLabel className="mb-1.5 block text-sm font-medium">
            Nome o codice offerta
          </FieldLabel>
          <div className="relative">
            <Search
              size={16}
              aria-hidden="true"
              className="pointer-events-none absolute top-3 left-3 text-stone-500"
            />
            <Input
              key={query}
              type="search"
              defaultValue={query}
              placeholder="Cerca nel catalogo"
              className="h-10 w-full rounded-lg border border-stone-400 bg-white pr-3 pl-9 text-sm outline-teal-800"
            />
          </div>
        </Field>
        <Button type="submit" className="h-10 px-4">
          Cerca
        </Button>
      </Form>
      <nav
        aria-label="Stato della revisione"
        className="flex flex-wrap gap-1 border-b border-stone-300 pb-3"
      >
        {(Object.keys(reviewFilters) as ReviewFilter[]).map((filter) => (
          <Link
            key={filter}
            href={listUrl(filter, query)}
            aria-current={status === filter ? "page" : undefined}
            className="rounded-full px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-200 focus-visible:outline-2 aria-[current=page]:bg-teal-900 aria-[current=page]:text-white"
          >
            {reviewFilters[filter]}
          </Link>
        ))}
      </nav>
      <p className="my-4 text-sm text-stone-600">
        {total === 1
          ? "1 esclusione"
          : `${total.toLocaleString("it-IT")} esclusioni`}
      </p>
      {cases.length === 0 ? (
        <p className="rounded-xl border border-stone-200 bg-white p-8 text-center text-stone-700">
          Nessuna esclusione corrisponde ai filtri scelti.
        </p>
      ) : (
        <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
          {cases.map((item) => (
            <li key={item.id}>
              <Link
                href={`/interno/revisioni/${item.id}`}
                aria-label={`Esamina ${item.name}, caso ${item.id}`}
                className="group flex items-center justify-between gap-4 px-4 py-4 hover:bg-stone-50 focus-visible:outline-2 focus-visible:-outline-offset-2 sm:px-6"
              >
                <div className="min-w-0">
                  <p className="mb-1 text-xs font-medium text-stone-600">
                    {item.fuel === "E" ? "Luce" : "Gas"}{" "}
                    <span aria-hidden="true">·</span>{" "}
                    {catalogDate(item.observedDay)}
                  </p>
                  <h2 className="text-base font-semibold leading-snug text-stone-950 group-hover:underline">
                    {item.name}
                  </h2>
                  <p className="mt-1 break-all font-mono text-xs text-stone-600">
                    {item.code}
                  </p>
                  <p className="mt-2 line-clamp-2 text-sm text-stone-700">
                    {item.reason}
                  </p>
                  <span className="mt-2 block sm:hidden">
                    <ReviewBadge status={item.status} />
                  </span>
                </div>
                <span className="flex shrink-0 items-center gap-4">
                  <span className="hidden sm:inline">
                    <ReviewBadge status={item.status} />
                  </span>
                  <ChevronRight
                    size={17}
                    aria-hidden="true"
                    className="text-stone-500"
                  />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav
          aria-label="Pagine delle esclusioni"
          className="mt-5 flex flex-wrap items-center justify-between gap-4 text-sm text-stone-700"
        >
          <span>
            Pagina {page} di {pages}
          </span>
          <div className="flex items-center gap-5">
            {page > 1 && (
              <Link
                className="inline-flex items-center gap-1.5 font-medium underline-offset-2 hover:underline"
                href={listUrl(status, query, page - 1)}
              >
                <ArrowLeft size={15} aria-hidden="true" /> Precedente
              </Link>
            )}
            {page < pages && (
              <Link
                className="inline-flex items-center gap-1.5 font-medium underline-offset-2 hover:underline"
                href={listUrl(status, query, page + 1)}
              >
                Successiva <ArrowRight size={15} aria-hidden="true" />
              </Link>
            )}
          </div>
        </nav>
      )}
    </>
  );
}

import type { ReviewStatus } from "@/lib/review/repository";

export type ReviewFilter = ReviewStatus | "all";

export const reviewFilters = {
  open: "Da esaminare",
  confirmed: "Confermate",
  readmitted: "Riammesse",
  all: "Tutte",
} satisfies Record<ReviewFilter, string>;

const badges = {
  open: ["Da esaminare", "border-amber-200 bg-amber-50 text-amber-900"],
  confirmed: [
    "Esclusione confermata",
    "border-stone-300 bg-stone-100 text-stone-800",
  ],
  readmitted: ["Riammissione", "border-teal-200 bg-teal-50 text-teal-900"],
} as const;

export function ReviewBadge({ status }: { status: ReviewStatus }) {
  const [text, colors] = badges[status];
  return (
    <span
      className={`inline-flex w-fit items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${colors}`}
    >
      {text}
    </span>
  );
}

const shortDate = new Intl.DateTimeFormat("it-IT", {
  dateStyle: "medium",
  timeZone: "UTC",
});

export function catalogDate(day: string) {
  return shortDate.format(new Date(`${day}T00:00:00Z`));
}

export function listUrl(status: ReviewFilter, query: string, page = 1) {
  const params = new URLSearchParams();
  if (status !== "open") params.set("stato", status);
  if (query) params.set("q", query);
  if (page > 1) params.set("pagina", String(page));
  const suffix = params.toString();
  return suffix ? `/interno/revisioni?${suffix}` : "/interno/revisioni";
}

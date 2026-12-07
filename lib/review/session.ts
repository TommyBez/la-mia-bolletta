import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const reviewSessionSeconds = 8 * 60 * 60;

export function reviewAccess(token: string | undefined, operator?: string) {
  if (!token || token.trim().length < 32) return null;
  return { token, operator: operator?.trim() || "Gestore del catalogo" };
}

type ReviewAccess = NonNullable<ReturnType<typeof reviewAccess>>;

function signature(access: ReviewAccess, expiry: number) {
  return createHmac("sha256", access.token)
    .update(JSON.stringify(["review", access.operator, expiry]))
    .digest();
}

export function openReviewSession(
  access: ReviewAccess | null,
  candidate: FormDataEntryValue | null,
  now: number,
) {
  if (!access || typeof candidate !== "string") return null;
  const expected = createHash("sha256").update(access.token).digest();
  const received = createHash("sha256").update(candidate).digest();
  if (!timingSafeEqual(expected, received)) return null;

  const expiry = Math.floor(now / 1000) + reviewSessionSeconds;
  return `${expiry}.${signature(access, expiry).toString("base64url")}`;
}

export function sessionReviewer(
  access: ReviewAccess | null,
  session: string | undefined,
  now: number,
) {
  if (!access || !session) return null;
  const parts = /^(\d{1,12})\.([A-Za-z0-9_-]{43})$/.exec(session);
  if (!parts) return null;
  const expiry = Number(parts[1]);
  if (expiry <= Math.floor(now / 1000)) return null;
  const expected = signature(access, expiry).toString("base64url");
  if (!timingSafeEqual(Buffer.from(parts[2]), Buffer.from(expected)))
    return null;
  return access.operator;
}

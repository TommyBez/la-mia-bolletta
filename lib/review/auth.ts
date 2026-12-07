import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import {
  openReviewSession,
  reviewAccess,
  reviewSessionSeconds,
  sessionReviewer,
} from "./session";

const cookieName = "review_session";
const cookieOptions = {
  path: "/interno",
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
} as const;

function configuredAccess() {
  return reviewAccess(
    process.env.REVIEW_ACCESS_TOKEN,
    process.env.REVIEW_OPERATOR,
  );
}

export async function requireReviewer(): Promise<string> {
  await connection();
  const session = (await cookies()).get(cookieName)?.value;
  const reviewer = sessionReviewer(configuredAccess(), session, Date.now());
  if (!reviewer) redirect("/interno/accesso");
  return reviewer;
}

export async function signInWithToken(token: FormDataEntryValue | null) {
  const access = configuredAccess();
  if (!access) return "L’accesso operatori è disabilitato in questo ambiente.";
  const session = openReviewSession(access, token, Date.now());
  if (!session) return "Chiave di accesso non valida.";
  (await cookies()).set(cookieName, session, {
    ...cookieOptions,
    maxAge: reviewSessionSeconds,
  });
  return null;
}

export async function clearReviewSession() {
  (await cookies()).set(cookieName, "", { ...cookieOptions, maxAge: 0 });
}

"use server";

import { redirect } from "next/navigation";
import { clearReviewSession, signInWithToken } from "@/lib/review/auth";

export async function signInReviewer(
  _previousError: string | null,
  formData: FormData,
) {
  const error = await signInWithToken(formData.get("token"));
  if (error) return error;
  redirect("/interno/revisioni");
}

export async function signOutReviewer() {
  await clearReviewSession();
  redirect("/interno/accesso");
}

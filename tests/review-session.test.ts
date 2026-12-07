import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import {
  openReviewSession,
  reviewAccess,
  reviewSessionSeconds,
  sessionReviewer,
} from "../lib/review/session";

test("review access requires a configured secret and a matching credential", () => {
  const now = Date.now();
  const token = randomBytes(32).toString("hex");
  const access = reviewAccess(token);
  assert.equal(reviewAccess(undefined), null);
  assert.equal(reviewAccess(" ".repeat(32)), null);
  assert.equal(reviewAccess("secret"), null);
  assert.equal(openReviewSession(null, token, now), null);
  assert.equal(openReviewSession(access, null, now), null);
  assert.equal(openReviewSession(access, token.slice(1), now), null);
});

test("a review session expires, detects tampering and binds the configured operator and key", () => {
  const now = Date.now();
  const token = randomBytes(32).toString("hex");
  const access = reviewAccess(token, "Operatore A");
  const session = openReviewSession(access, token, now);
  assert.ok(session);
  assert.equal(sessionReviewer(access, session, now), "Operatore A");
  assert.equal(sessionReviewer(null, session, now), null);
  assert.equal(sessionReviewer(access, undefined, now), null);
  assert.equal(sessionReviewer(access, token, now), null);
  assert.equal(
    sessionReviewer(access, session, now + reviewSessionSeconds * 1000),
    null,
  );
  const [expiry, mac] = session.split(".");
  assert.equal(
    sessionReviewer(access, `${Number(expiry) + 10}.${mac}`, now),
    null,
  );
  assert.equal(
    sessionReviewer(reviewAccess(token, "Operatore B"), session, now),
    null,
  );
  assert.equal(
    sessionReviewer(
      reviewAccess(randomBytes(32).toString("hex"), "Operatore A"),
      session,
      now,
    ),
    null,
  );
});

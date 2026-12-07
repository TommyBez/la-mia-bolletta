<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Agent skills

### Issue tracker

Track issues and specs in GitHub Issues. See `docs/agents/issue-tracker.md`.

### Triage labels

Use the five canonical triage labels defined in `docs/agents/triage-labels.md`.

### Domain docs

This app has one domain context. Before exploring a feature, read `docs/agents/domain.md`.

## Product decisions and verification

Use the agreed product behavior in the issue and the project decisions to resolve implementation questions autonomously. If an open choice changes which offers a customer sees or how they rank, bring the owner one concrete example, the recommended outcome and its consequence.

For seller notes, use AI to interpret what the seller requires. Use deterministic checks to locate the quoted passage in the original XML, identify the offer or discount it belongs to, and compare structured codes and amounts. Do not use a keyword list to confirm or overrule the meaning of the seller's words.

When changing an admission or ranking rule, verify the expected outcome on a real offer and a nearby case that should give a different result. For language-sensitive rules, also check that equivalent wording preserves the outcome. When a rule fails, inspect the rest of the import path for the same assumption. Report the customer impact, the evidence and where the check ran.

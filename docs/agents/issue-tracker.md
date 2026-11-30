# GitHub Issues

Issues and specs live in `TommyBez/la-mia-bolletta`. Run `gh` from the repository.

- Publish a ticket or spec with `gh issue create --title "..." --body-file <file>`.
- Read a ticket with `gh issue view <number> --json number,title,body,labels,comments`.
- Find tickets with `gh issue list --state open` and filter by `--label` as needed.
- Update labels with `gh issue edit`, add a comment with `gh issue comment`,
  and close a resolved issue with `gh issue close`.

PRs as a request surface: no.

## Wayfinder

Keep the map in an issue labelled `wayfinder:map`. Link each ticket as a sub-issue
and label it `wayfinder:research`, `wayfinder:prototype`, `wayfinder:grilling`,
or `wayfinder:task`. If sub-issues are unavailable, add the child to the map's
task list and put `Part of #<map>` in the child body.

Record blockers with GitHub issue dependencies. If unavailable, add
`Blocked by: #<number>` to the child body. Claim the first open, unassigned
ticket in map order whose blockers are all closed. Assign it to yourself with
`gh issue edit <number> --add-assignee @me`. Comment with the result, close the
ticket, and add a summary and link to the map's Decisions-so-far section.

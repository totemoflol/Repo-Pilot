# Contributing to RepoPilot

Thank you for helping. By taking part you agree to the [code of conduct](CODE_OF_CONDUCT.md).

## Setup

1. Install Node.js 22.12 or newer and run `npm ci`.
2. Start the app with `npm run dev`. A token is optional, see `.env.example`.
3. Before opening a pull request, run `npm run check` and, for changes to pages or the API, `npm run test:e2e`.

## Reporting a wrong result

Open an issue with the repository's address, the check, what the report says and what is true. A wrong result is a bug, also when the cause is an unusual file layout.

## Rules for checks

- **Say only what was seen.** Finding test files does not mean that tests pass.
- **Unknown is not a pass, and not a failure.** If data could not be fetched, the check is `unavailable`.
- Every check has an explanation. Every finding says what is wrong, why it matters and how to fix it.
- Link the file or page that shows it wherever there is one.

## Adding or changing a check

1. Analyzers are in `src/lib/analyzers`, one file per category. They are synchronous functions and make no requests. Data they need is collected in `src/lib/scan/run-scan.ts`.
2. The points of all checks in a category must add up to its `weight`, and all weights to 100. Tests enforce both.
3. Add tests to `tests/unit/analyzers.test.ts`. `tests/fixtures/repositories.ts` holds three invented repositories of different quality.
4. Run `npm run example` to rebuild the example report.

## Security rules for code

- Outgoing requests go through `src/lib/net/safe-fetch.ts`. A new host needs a reason in the pull request.
- Never run, import or evaluate anything from a scanned repository.
- Everything that comes from a repository or an API is untrusted: validate it, and escape it on output.
- Environment variables are read in `src/lib/server/env.ts` only. Nothing secret may reach a client component.

## Pull requests

Keep them small and to one topic, describe what changes for users, and add a line to `CHANGELOG.md` under "Unreleased". For larger ideas, open an issue first.

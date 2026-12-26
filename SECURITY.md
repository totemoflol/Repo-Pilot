# Security Policy

## Supported versions

Only the newest version on the `main` branch receives fixes.

## Reporting a vulnerability

Please do not open a public issue. Use **Security → Report a vulnerability** on the [repository page](https://github.com/totemoflol/Repo-Pilot/security/advisories/new) to send a private report with the steps to reproduce it and what an attacker could do.

If that form is not available, open an issue that only asks for a private contact, without any details.

This is a volunteer project, so no response time is promised.

## Of particular interest

- Making the server contact a host outside the allowlist (`src/lib/net/safe-fetch.ts`)
- Reading the server's GitHub token, or data of private repositories through it
- Script or markup injection through the contents of a scanned repository
- Making a scan use far more time or memory than `src/lib/scan/limits.ts` allows

## Running a public instance

Use a token that can only read public repositories, and a reverse proxy that sets `X-Forwarded-For` itself. Do not set `REPOPILOT_TEST_UPSTREAM`; it exists for the browser tests.

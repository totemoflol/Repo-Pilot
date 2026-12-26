# RepoPilot

**Know your repo. Fix what matters.**

RepoPilot scans a public GitHub repository and writes a health report: a score out of 100, the reason for every point, and a list of problems with a suggested fix for each. No account is needed.

![Example report with a score of 43, points per category and one critical finding](docs/images/report.png)

The repository in the picture is invented for the tests. The analyzers that produced the report are the real ones. The same report as text: [docs/example-report.md](docs/example-report.md).

## What it checks

| Category | Points | Looks at |
| --- | ---: | --- |
| Documentation | 20 | README, installation, usage, contribution guide, changelog, code of conduct |
| Testing and CI | 20 | Test files, test framework, whether CI contains a command that runs tests |
| Dependency maintenance | 20 | Lockfile, versions compared with the registry, published security advisories |
| Licence | 15 | Licence file, whether its text is a known licence, agreement with the package manifest |
| Maintenance activity | 15 | Archive status, last commit, recent commits, releases, branch protection |
| GitHub configuration | 10 | Workflows, issue and pull request templates, security policy, update bot, code owners |

The score is the share of points earned **among those that could be assessed**. What could not be found out is shown as unavailable and left out; it never counts as a pass. With fewer than 50 assessed points there is no total.

Dependencies are read for npm (including pnpm and Yarn), Python, Rust and Go. Reports can be exported as Markdown.

## Installation

You need Node.js 22.12 or newer.

```bash
git clone https://github.com/totemoflol/Repo-Pilot.git
cd Repo-Pilot
npm ci
```

## Usage

```bash
npm run build
npm start
```

Open <http://localhost:3000> and enter an address such as `github.com/owner/repository`. Add `/tree/branch-name` to scan another branch.

### Environment variables

All are optional. Copy `.env.example` to `.env.local` to set them.

| Variable | Default | Purpose |
| --- | --- | --- |
| `GITHUB_TOKEN` | none | Raises GitHub's limit from 60 to 5,000 requests an hour. Used on the server only. Create a fine-grained token with read-only access to public repositories and nothing else. |
| `SCAN_RATE_LIMIT_PER_MINUTE` | 10 | Scans one client address may start in a minute |
| `REPORT_CACHE_TTL_SECONDS` | 600 | How long a finished report is reused; 0 turns it off |

A scan takes roughly 10 GitHub requests, so without a token about 6 scans an hour are possible.

Behind an outbound proxy, start the server with `NODE_USE_ENV_PROXY=1` and `HTTPS_PROXY` set.

## Local development

```bash
npm run dev         # development server
npm run check       # lint, type check and unit tests
npm run test:e2e    # browser tests; run "npx playwright install chromium" once before
npm run example     # rebuild the example report after changing an analyzer
```

The tests never contact GitHub. They run against invented repositories in `tests/fixtures`.

## Architecture

```text
browser ── POST /api/scan ──> route handler: validate, limit, cache
                                  │
                              runScan: repository → files → activity → contents → dependencies
                                  │        (every request goes through net/safe-fetch)
                              analyzers: pure functions over the collected data
                                  │
                              scoring → report
browser <── stream of real stage events, then the report
```

| Folder | Holds |
| --- | --- |
| `src/app`, `src/components`, `src/hooks` | Pages, the API route and the interface |
| `src/lib/net` | The only place that makes outgoing requests: host allowlist, timeouts, size limits |
| `src/lib/github` | Address parsing, API client, file access |
| `src/lib/dependencies` | Manifests, lockfiles, version comparison, registries and advisories |
| `src/lib/analyzers` | One file per category |
| `src/lib/scoring`, `src/lib/report` | Score, report schema, Markdown export |
| `src/lib/scan` | The scan itself, its limits, cache and rate limiter |

**Security.** Only GitHub, four package registries and OSV.dev can be contacted, over HTTPS, and redirects to other hosts are refused. Code from a repository is never run. Files are read as text, limited in number and size, and not stored; only the finished report is cached, in memory. Private repositories are reported as not found, even if the server's token could read them.

**Data sources.** GitHub REST API; the npm, PyPI, crates.io and Go registries; npm's advisory endpoint for npm packages and [OSV.dev](https://osv.dev) for the others.

## Known limitations

- Tests are found, not run. "CI runs the tests" means a test command is present, not that the last run passed.
- Documentation, tests and CI commands are recognised by names and patterns. Unusual layouts can be missed.
- Only direct dependencies are looked up: at most 60, from at most 6 manifests. Packages they pull in are not checked.
- Without a lockfile or exact pin, the version in use is unknown. Advisories are then checked for the oldest version the range allows and reported only as a recommendation.
- Ruby, PHP, Java, .NET and other ecosystems are named but not analyzed.
- New major versions of Go modules have a new name and are not noticed.
- The answers of OSV.dev were only tested against recorded shapes, not the live service, because the development environment blocked it.
- Licence recognition is not legal advice.
- Cache and rate limiter live in the memory of one server process. The limiter trusts `X-Forwarded-For`, so a public instance needs a reverse proxy that sets this header.
- Reports live in the browser tab. Opening a report address elsewhere starts a new scan.
- Forges other than GitHub.com and private repositories are not supported.

## Roadmap

- Indirect dependencies from lockfiles
- More ecosystems, starting with Ruby and Java
- A shared store for cache and limits, for more than one server
- A command-line version and a GitHub Action that use the same analyzers
- Comparing two reports of the same repository

## Contributing

Bug reports, false results and new checks are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains the setup and how to add an analyzer check. Please report vulnerabilities as described in [SECURITY.md](SECURITY.md).

## Licence

[MIT](LICENSE). The B612 fonts are licensed under the SIL Open Font License. RepoPilot is not affiliated with GitHub.

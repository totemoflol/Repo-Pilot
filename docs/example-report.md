<!-- Written by "npm run example" from an invented test repository (tests/fixtures/repositories.ts). Not a real project. -->

# RepoPilot report: fixture-labs/weekend-tool

**Health score: 43 / 100** (Needs attention)

41.7 of the 98 points that could be assessed. The other 2 are left out because the information was unavailable or does not apply.

Scanned on 15 Jun 2026 at main, commit [`a1b2c3d`](https://github.com/fixture-labs/weekend-tool/commit/a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4).

## Score by category

| Category | Earned | Assessed | Weight |
| --- | ---: | ---: | ---: |
| Documentation | 8 | 20 | 20 |
| Licence | 8 | 13 | 15 |
| Testing and CI | 14 | 20 | 20 |
| Dependency maintenance | 2.7 | 20 | 20 |
| GitHub configuration | 2 | 10 | 10 |
| Maintenance activity | 7 | 15 | 15 |

## Critical findings (1)

### photo-dates 1.4.0 has 1 known advisory

Prototype pollution in photo-dates (high).

- **Why it matters:** The project uses a version with a published weakness. Whether it can be exploited depends on how the package is used.
- **Suggested fix:** Update photo-dates (newest version: 3.0.0) to a version outside the affected range, and check the advisory for details.
- **Evidence:** [package.json](https://github.com/fixture-labs/weekend-tool/blob/a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4/package.json), [GHSA-aaaa-bbbb-cccc (photo-dates)](https://github.com/advisories/GHSA-aaaa-bbbb-cccc)

## Warnings (5)

### The README has no usage instructions

RepoPilot found no heading or command about usage in README.md.

- **Why it matters:** Without an example, readers have to work out from the source how the project is meant to be used.
- **Suggested fix:** Add a “Usage” section with the smallest complete example and its result.
- **Evidence:** [README.md](https://github.com/fixture-labs/weekend-tool/blob/a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4/README.md)

### The licence could not be identified

A licence file exists, but its text matches no standard licence. It may be custom, changed or incomplete.

- **Why it matters:** Companies and package tools rely on standard identifiers. An unknown text has to be read by a person before the code can be used.
- **Suggested fix:** Use the unchanged text of a standard licence. If the terms are custom on purpose, say so in the README.
- **Evidence:** [LICENSE](https://github.com/fixture-labs/weekend-tool/blob/a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4/LICENSE)
- **Read more:** [Choose a License](https://choosealicense.com/)

### CI does not seem to run tests

RepoPilot read 1 CI file and found no known test command. A command hidden in a script would not be recognised.

- **Why it matters:** A green check mark suggests that a change was tested. Without tests in CI it says much less.
- **Suggested fix:** Add a step that runs the test command, for example “npm test” or “pytest”.
- **Evidence:** [.github/workflows/lint.yml](https://github.com/fixture-labs/weekend-tool/blob/a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4/.github/workflows/lint.yml)

### 2 dependencies are a breaking release behind

photo-dates 1.4.0 → 3.0.0, mocha ^10.0.0 → 11.0.0.

- **Why it matters:** Old major versions stop receiving fixes, and the step to the newest one grows with every release that is skipped.
- **Suggested fix:** Update one package at a time, read its migration notes and run the tests in between.
- **Evidence:** [package.json](https://github.com/fixture-labs/weekend-tool/blob/a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4/package.json)

### There is no security policy

No SECURITY file was found.

- **Why it matters:** Somebody who finds a vulnerability has no private way to report it and may publish it instead.
- **Suggested fix:** Add SECURITY.md with the supported versions and a private contact, and turn on private vulnerability reporting.
- **Read more:** [GitHub: Adding a security policy](https://docs.github.com/en/code-security/getting-started/adding-a-security-policy-to-your-repository)

## Recommendations (12)

### The README is very short

README.md holds fewer than 300 characters of text.

- **Why it matters:** A few words rarely answer what a project does, who it is for and what state it is in.
- **Suggested fix:** Describe the problem the project solves, its status and its main features.
- **Evidence:** [README.md](https://github.com/fixture-labs/weekend-tool/blob/a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4/README.md)

### There is no contribution guide

No CONTRIBUTING file was found.

- **Why it matters:** GitHub shows this file to everyone who opens an issue or a pull request. It saves both sides a round of questions.
- **Suggested fix:** Add CONTRIBUTING.md with the development setup, how to run the tests and what a good pull request looks like.
- **Read more:** [GitHub: Setting guidelines for contributors](https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/setting-guidelines-for-repository-contributors)

### Changes are not documented

There is no changelog file, and no release with notes.

- **Why it matters:** Users need to know what an update changes before they install it.
- **Suggested fix:** Keep a CHANGELOG.md, or write notes for each GitHub release.
- **Read more:** [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)

### There is no code of conduct

No CODE\_OF\_CONDUCT file was found.

- **Why it matters:** It tells newcomers what behaviour is expected and where to turn when something goes wrong.
- **Suggested fix:** Add a CODE\_OF\_CONDUCT.md. GitHub offers templates under Insights \> Community Standards of weekend-tool.
- **Read more:** [GitHub: Adding a code of conduct](https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/adding-a-code-of-conduct-to-your-project)

### Installed versions are not fixed

package.json has no lockfile next to it or in the root folder.

- **Why it matters:** Two installs a week apart can fetch different versions, so a bug may appear on one machine only.
- **Suggested fix:** Commit the lockfile your package manager writes. Libraries sometimes leave it out on purpose, because their users ignore it; for contributors and CI it still helps.
- **Evidence:** [package.json](https://github.com/fixture-labs/weekend-tool/blob/a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4/package.json)

### Version ranges still allow releases with known advisories

old-args ^2.0.0. The oldest version each range allows was looked up, because no exact version is known.

- **Why it matters:** A fresh install usually gets a newer, fixed version. An existing install may stay on the affected one.
- **Suggested fix:** Raise the lower end of these ranges to the first fixed version.
- **Evidence:** [GHSA-dddd-eeee-ffff (old-args)](https://github.com/advisories/GHSA-dddd-eeee-ffff)

### There are no issue templates

No issue template or issue form was found.

- **Why it matters:** Reports without steps, versions and expected results cost a round of questions each.
- **Suggested fix:** Add issue forms for bugs and ideas in .github/ISSUE\_TEMPLATE.
- **Read more:** [GitHub: Issue and pull request templates](https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests)

### There is no pull request template

No pull request template was found.

- **Why it matters:** A short checklist reminds contributors to explain the change and to run the tests.
- **Suggested fix:** Add .github/PULL\_REQUEST\_TEMPLATE.md with a summary, a link to the issue and a checklist.
- **Read more:** [GitHub: Creating a pull request template](https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/creating-a-pull-request-template-for-your-repository)

### Dependency updates are not automated

There is no .github/dependabot.yml and no Renovate configuration. Alerts switched on only in the repository settings cannot be seen from outside.

- **Why it matters:** Small, regular updates are easier to review than a big jump after a year, and security fixes arrive sooner.
- **Suggested fix:** Add .github/dependabot.yml for your package ecosystem and for github-actions.
- **Read more:** [GitHub: Dependabot version updates](https://docs.github.com/en/code-security/dependabot/dependabot-version-updates/configuring-dependabot-version-updates)

### There is no CODEOWNERS file

No CODEOWNERS file was found in the root, .github or docs folder.

- **Why it matters:** With more than one maintainer, it makes sure that changes reach somebody who knows the code.
- **Suggested fix:** Add .github/CODEOWNERS and list who looks after which folder. A project with one maintainer can do without it.
- **Read more:** [GitHub: About code owners](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners)

### There are no releases

The repository has no published GitHub release.

- **Why it matters:** Users have no fixed version to rely on and no notice when something changes.
- **Suggested fix:** Tag a version and publish it as a release. If the project is not meant to be versioned, this can be ignored.
- **Read more:** [GitHub: Managing releases](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository)

### The branch main is not protected

GitHub reports no branch protection and no ruleset for it.

- **Why it matters:** A wrong push can overwrite history or skip review and tests.
- **Suggested fix:** Add a ruleset that blocks force pushes and asks for passing checks before merging.
- **Read more:** [GitHub: About rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets)

## All checks

### Documentation: 8 of 20 points

| Check | Result | Points | Explanation |
| --- | --- | ---: | --- |
| README | Pass | 5 / 5 | The repository has a README. |
| Installation instructions | Partial | 3 / 4 | The README shows code that covers installation, but has no section for it. |
| Usage instructions | Fail | 0 / 4 | No usage section or command was found in the README. |
| Contribution guide | Fail | 0 / 3 | No CONTRIBUTING file was found. |
| Changelog | Fail | 0 / 2 | There is no changelog file, and no release with notes. |
| Code of conduct | Fail | 0 / 2 | No CODE\_OF\_CONDUCT file was found. |

### Licence: 8 of 13 points. 2 more were not assessed

| Check | Result | Points | Explanation |
| --- | --- | ---: | --- |
| Licence file | Pass | 7 / 7 | A licence file is present. That alone does not say what it allows. |
| Recognised licence | Partial | 1 / 6 | The text matches no licence RepoPilot or GitHub recognises. |
| Manifest agrees with the licence file | Not applicable | – | There is no pair of licence file and manifest entry to compare. |

### Testing and CI: 14 of 20 points

| Check | Result | Points | Explanation |
| --- | --- | ---: | --- |
| Test files | Pass | 8 / 8 | 1 test file found (50% of 2 code files). RepoPilot does not run them, so it cannot say whether they pass. |
| Test framework | Pass | 4 / 4 | Detected: Mocha. |
| CI runs the tests | Partial | 2 / 8 | CI is configured, but no test command RepoPilot knows was found in it. |

### Dependency maintenance: 2.7 of 20 points

| Check | Result | Points | Explanation |
| --- | --- | ---: | --- |
| Reproducible versions | Fail | 0 / 4 | No lockfile or exact pins for package.json. |
| Up-to-date dependencies | Fail | 2.7 / 8 | 2 of 3 verified dependencies are a breaking release behind, 0 have a smaller update. Looked at 3 direct dependencies. |
| Known vulnerabilities | Fail | 0 / 8 | 1 dependency has known advisories in the version that is used. Looked at 3 direct dependencies; packages they pull in were not checked. |

### GitHub configuration: 2 of 10 points

| Check | Result | Points | Explanation |
| --- | --- | ---: | --- |
| Automated workflows | Pass | 2 / 2 | 1 GitHub Actions workflow found. |
| Issue templates | Fail | 0 / 2 | No issue template or issue form was found. |
| Pull request template | Fail | 0 / 1 | No pull request template was found. |
| Security policy | Fail | 0 / 2 | No SECURITY file was found. |
| Automatic dependency updates | Fail | 0 / 2 | No Dependabot or Renovate configuration was found in the repository. |
| Code owners | Fail | 0 / 1 | No CODEOWNERS file was found in the root, .github or docs folder. |

### Maintenance activity: 7 of 15 points

| Check | Result | Points | Explanation |
| --- | --- | ---: | --- |
| Not archived | Pass | 3 / 3 | The repository accepts changes. |
| Last commit | Partial | 4 / 5 | The newest commit on main was made 5 months ago. |
| Recent commits | Fail | 0 / 3 | 0 commits in the last 90 days. |
| Releases | Fail | 0 / 2 | No GitHub release was published. Tags and versions in package registries are not counted. |
| Branch protection | Fail | 0 / 2 | GitHub reports neither protection nor rules for main. |
| Open issues and pull requests | Info | – | 7 open issues and 2 open pull requests. Not scored: a high number can mean popularity as well as neglect. |

## Repository

> A command-line tool from a weekend, grown since

- **Address:** <https://github.com/fixture-labs/weekend-tool>
- **Licence detected:** none identified
- **Stars / forks:** 0 / 0
- **Open issues / pull requests:** 7 / 2
- **Created:** 27 Jan 2022
- **Last commit:** 26 Jan 2026
- **Archived:** no
- **Languages:** JavaScript 96.2%, Shell 3.8%
- **Detected technologies:** Mocha, GitHub Actions

## Direct dependencies

| Package | Declared | Resolved | Newest | State | Advisories |
| --- | --- | --- | --- | --- | ---: |
| `photo-dates` | 1.4.0 | 1.4.0 | 3.0.0 | breaking release behind | 1 |
| `old-args` | ^2.0.0 | – | 2.5.0 | up to date | 1 |
| `mocha` (dev) | ^10.0.0 | – | 11.0.0 | breaking release behind | 0 |

## Gaps in this scan

- 1 dependency from local folders, git or other addresses could not be compared with a registry.

---

Created with RepoPilot. It reads files and public metadata; it does not run any code from the repository.

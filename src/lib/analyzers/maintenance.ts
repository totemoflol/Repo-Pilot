import { ACTIVITY_WINDOW_DAYS } from "@/lib/scan/limits";
import { plural } from "@/lib/utils";
import { ResultBuilder } from "./result";
import type { Analyzer } from "./types";

const DAY = 86_400_000;

export const maintenanceAnalyzer: Analyzer = {
  id: "maintenance",
  label: "Maintenance activity",
  weight: 15,
  analyze(context) {
    const r = new ResultBuilder("maintenance", context);
    const { repo, ref, activity, now } = context;
    const daysSince = (iso: string) => Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / DAY));
    const ago = (days: number) => (days === 0 ? "today" : days < 60 ? `${plural(days, "day")} ago` : days < 730 ? `${Math.round(days / 30)} months ago` : `${Math.floor(days / 365)} years ago`);

    if (repo.archived) {
      r.check({ id: "archived", label: "Not archived", max: 3, status: "fail", explanation: "The owner has archived this repository. It is read-only.", evidence: [r.page("Repository", "")] });
      r.finding({
        id: "archived",
        severity: "critical",
        title: "The repository is archived",
        description: "GitHub marks it as archived: no changes, issues or pull requests are possible.",
        why: "Bugs and vulnerabilities will not be fixed here any more.",
        fix: "Look for a successor named in the README, or for an active fork. Maintainers can unarchive it in the settings.",
        evidence: [r.page("Repository", "")],
        docs: { label: "GitHub: Archiving repositories", url: "https://docs.github.com/en/repositories/archiving-a-github-repository/archiving-repositories" },
      });
    } else {
      r.check({ id: "archived", label: "Not archived", max: 3, status: "pass", explanation: "The repository accepts changes." });
    }

    const commits = r.page("Commits", `/commits/${ref.sha}`);
    if (!ref.committedAt) {
      r.check({ id: "last-commit", label: "Last commit", max: 5, status: "unavailable", explanation: "GitHub gave no date for the newest commit." });
    } else {
      const days = daysSince(ref.committedAt);
      const earned = days <= 90 ? 5 : days <= 180 ? 4 : days <= 365 ? 2 : 0;
      r.check({ id: "last-commit", label: "Last commit", max: 5, earned, status: earned === 5 ? "pass" : earned ? "partial" : "fail", explanation: `The newest commit on ${ref.name} was made ${ago(days)}.`, evidence: [commits] });
      if (days > 365 && !repo.archived) {
        r.finding({
          id: "last-commit",
          severity: "warning",
          title: "No commit for more than a year",
          description: `The newest commit on ${ref.name} was made ${ago(days)}.`,
          why: "The project may be finished or abandoned. From outside the two look the same, so users hesitate to rely on it.",
          fix: "Say in the README what state the project is in. If nobody looks after it any more, archive it or look for a new maintainer.",
          evidence: [commits],
        });
      }
    }

    const recent = activity.recentCommits;
    if (!recent.ok) {
      r.check({ id: "activity", label: "Recent commits", max: 3, status: "unavailable", explanation: recent.reason });
    } else {
      const { count, byBots, more } = recent.value;
      const people = count - byBots;
      const earned = people >= 10 || more ? 3 : people >= 1 ? 2 : count > 0 ? 1 : 0;
      r.check({
        id: "activity", label: "Recent commits", max: 3, earned,
        status: earned === 3 ? "pass" : earned ? "partial" : "fail",
        explanation: `${more ? "More than " : ""}${plural(count, "commit")} in the last ${ACTIVITY_WINDOW_DAYS} days${byBots ? `, ${byBots} of them ${more ? "(of the newest 100) " : ""}by bots` : ""}.`,
        evidence: [commits],
      });
    }

    const releases = activity.releases;
    if (!releases.ok) {
      r.check({ id: "releases", label: "Releases", max: 2, status: "unavailable", explanation: releases.reason });
    } else {
      const latest = releases.value.find((release) => release.publishedAt);
      if (!latest?.publishedAt) {
        r.check({ id: "releases", label: "Releases", max: 2, status: "fail", explanation: "No GitHub release was published. Tags and versions in package registries are not counted." });
        r.finding({
          id: "releases",
          severity: "recommendation",
          title: "There are no releases",
          description: "The repository has no published GitHub release.",
          why: "Users have no fixed version to rely on and no notice when something changes.",
          fix: "Tag a version and publish it as a release. If the project is not meant to be versioned, this can be ignored.",
          docs: { label: "GitHub: Managing releases", url: "https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository" },
        });
      } else {
        const days = daysSince(latest.publishedAt);
        r.check({ id: "releases", label: "Releases", max: 2, earned: days <= 365 ? 2 : 1, status: days <= 365 ? "pass" : "partial", explanation: `The newest release, ${latest.tag}, was published ${ago(days)}.`, evidence: [r.page("Releases", "/releases")] });
      }
    }

    const guarded = activity.branchProtected;
    if (!guarded.ok) {
      r.check({ id: "branch-protection", label: "Branch protection", max: 2, status: "unavailable", explanation: guarded.reason });
    } else if (guarded.value) {
      r.check({ id: "branch-protection", label: "Branch protection", max: 2, status: "pass", explanation: `GitHub reports protection or rules for ${ref.name}. The exact rules are not all public.`, evidence: [r.page("Rules", "/rules")] });
    } else {
      r.check({ id: "branch-protection", label: "Branch protection", max: 2, status: "fail", explanation: `GitHub reports neither protection nor rules for ${ref.name}.` });
      r.finding({
        id: "branch-protection",
        severity: "recommendation",
        title: `The branch ${ref.name} is not protected`,
        description: "GitHub reports no branch protection and no ruleset for it.",
        why: "A wrong push can overwrite history or skip review and tests.",
        fix: "Add a ruleset that blocks force pushes and asks for passing checks before merging.",
        docs: { label: "GitHub: About rulesets", url: "https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets" },
      });
    }

    const pulls = activity.openPulls;
    r.check({
      id: "open-work", label: "Open issues and pull requests", status: pulls.ok ? "info" : "unavailable",
      explanation: pulls.ok
        ? `${repo.issuesEnabled ? plural(Math.max(0, repo.openIssuesAndPulls - pulls.value), "open issue") : "Issues are switched off"} and ${plural(pulls.value, "open pull request")}. Not scored: a high number can mean popularity as well as neglect.`
        : `${plural(repo.openIssuesAndPulls, "open issue or pull request", "open issues and pull requests")} together. ${pulls.reason}`,
      evidence: [r.page("Issues", "/issues"), r.page("Pull requests", "/pulls")],
    });
    return r.build();
  },
};

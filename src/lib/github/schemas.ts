import { z } from "zod";

/** Only the fields RepoPilot uses. Everything from GitHub passes through these. */

export const repoSchema = z.object({
  name: z.string(),
  full_name: z.string(),
  private: z.boolean(),
  owner: z.object({ login: z.string(), avatar_url: z.string() }),
  description: z.string().nullable(),
  fork: z.boolean(),
  archived: z.boolean(),
  disabled: z.boolean().optional(),
  created_at: z.string(),
  pushed_at: z.string().nullable(),
  default_branch: z.string(),
  stargazers_count: z.number(),
  forks_count: z.number(),
  open_issues_count: z.number(),
  has_issues: z.boolean(),
  size: z.number(),
  language: z.string().nullable(),
  topics: z.array(z.string()).optional(),
  license: z.object({ spdx_id: z.string().nullable() }).nullable(),
});

const gitCommit = z.object({
  sha: z.string().regex(/^[\da-f]{40,64}$/),
  commit: z.object({ committer: z.object({ date: z.string() }).nullable() }),
  author: z.object({ type: z.string().optional() }).nullable(),
});

export const commitSchema = gitCommit;
export const commitsSchema = z.array(gitCommit);
export const branchSchema = z.object({ name: z.string(), commit: gitCommit, protected: z.boolean() });
export const matchingRefsSchema = z.array(z.object({ ref: z.string() }));
export const rulesSchema = z.array(z.object({ type: z.string() }));
export const pullsSchema = z.array(z.object({ number: z.number() }));
export const languagesSchema = z.record(z.string(), z.number());

export const treeSchema = z.object({
  truncated: z.boolean(),
  tree: z.array(
    z.object({ path: z.string(), mode: z.string(), type: z.string(), sha: z.string(), size: z.number().optional() }),
  ),
});

export const releasesSchema = z.array(
  z.object({
    tag_name: z.string(),
    draft: z.boolean(),
    prerelease: z.boolean(),
    published_at: z.string().nullable(),
    body: z.string().nullable().optional(),
  }),
);

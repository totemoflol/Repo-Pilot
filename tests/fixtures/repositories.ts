/**
 * Invented repositories of three quality levels. They exist only here: tests,
 * the end-to-end stub and the labelled example report are built from them.
 */
export interface FixtureRepo {
  owner: string;
  name: string;
  files: Record<string, string>;
  description?: string;
  defaultBranch?: string;
  otherBranches?: string[];
  private?: boolean;
  archived?: boolean;
  /** Days before FIXTURE_NOW. */
  lastCommitDaysAgo?: number;
  commits?: { people: number; bots: number };
  releases?: { tag: string; daysAgo: number; notes: string }[];
  issuesAndPulls?: number;
  pulls?: number;
  protected?: boolean;
  license?: string | null;
  languages?: Record<string, number>;
  /** GitHub cuts the recursive list after this many files. */
  truncateAfter?: number;
}

export const FIXTURE_NOW = new Date("2026-06-15T12:00:00Z");

const MIT = `MIT License

Copyright (c) 2026 Example

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, subject to the following conditions: ...`;

export const wellKept: FixtureRepo = {
  owner: "fixture-labs",
  name: "tidy-parser",
  description: "A small parser that is looked after well",
  otherBranches: ["feature/streaming"],
  lastCommitDaysAgo: 3,
  commits: { people: 24, bots: 6 },
  releases: [{ tag: "v2.1.0", daysAgo: 20, notes: "Faster parsing" }],
  issuesAndPulls: 14,
  pulls: 3,
  protected: true,
  license: "MIT",
  languages: { TypeScript: 9000, JavaScript: 1000 },
  files: {
    "README.md": `# tidy-parser\n\nParses small documents into a tree. It has no opinion about what you do with the tree, keeps the position of every node, and reports mistakes with a line and a column. It runs in Node.js and in browsers, has no dependencies besides a small tokenizer, and is used through a single function that takes text and returns a tree.\n\n## Installation\n\n\`\`\`sh\nnpm install tidy-parser\n\`\`\`\n\n## Usage\n\n\`\`\`ts\nconst tree = parse(text);\n\`\`\`\n`,
    LICENSE: MIT,
    "CONTRIBUTING.md": "# Contributing",
    "CHANGELOG.md": "# Changelog",
    "CODE_OF_CONDUCT.md": "# Code of conduct",
    "SECURITY.md": "# Security",
    ".github/CODEOWNERS": "* @fixture-labs",
    ".github/dependabot.yml": "version: 2",
    ".github/PULL_REQUEST_TEMPLATE.md": "## Summary",
    ".github/ISSUE_TEMPLATE/bug.yml": "name: Bug",
    ".github/ISSUE_TEMPLATE/config.yml": "blank_issues_enabled: false",
    ".github/workflows/ci.yml": "on: [push]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: npm ci\n      - run: npm run check\n",
    "package.json": JSON.stringify({
      name: "tidy-parser",
      license: "MIT",
      scripts: { check: "npm run lint && npm test", lint: "eslint .", test: "vitest run" },
      dependencies: { "tiny-tokens": "^3.0.0" },
      devDependencies: { vitest: "^4.0.0", typescript: "^5.9.0" },
    }),
    "package-lock.json": JSON.stringify({
      lockfileVersion: 3,
      packages: {
        "node_modules/tiny-tokens": { version: "3.2.0" },
        "node_modules/vitest": { version: "4.1.0" },
        "node_modules/typescript": { version: "5.9.2" },
      },
    }),
    "src/index.ts": "export {};",
    "src/index.test.ts": "export {};",
  },
};

export const middling: FixtureRepo = {
  owner: "fixture-labs",
  name: "weekend-tool",
  description: "A command-line tool from a weekend, grown since",
  lastCommitDaysAgo: 140,
  commits: { people: 0, bots: 0 },
  releases: [],
  issuesAndPulls: 9,
  pulls: 2,
  license: "NOASSERTION",
  languages: { JavaScript: 5000, Shell: 200 },
  files: {
    "README.md": "# weekend-tool\n\nRenames photos by the date they were taken.\n\n```sh\nnpm install -g weekend-tool\n```\n",
    LICENSE: "You may use this at home. Ask me about anything else.",
    ".github/workflows/lint.yml": "on: [push]\njobs:\n  lint:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npx eslint .\n",
    "package.json": JSON.stringify({
      name: "weekend-tool",
      scripts: { test: 'echo "Error: no test specified" && exit 1' },
      dependencies: { "photo-dates": "1.4.0", "old-args": "^2.0.0", "local-helper": "file:./helper" },
      devDependencies: { mocha: "^10.0.0" },
    }),
    "bin/tool.js": "",
    "test/rename.js": "",
  },
};

export const neglected: FixtureRepo = {
  owner: "fixture-labs",
  name: "old-scripts",
  lastCommitDaysAgo: 1400,
  archived: true,
  commits: { people: 0, bots: 0 },
  license: null,
  languages: { Python: 900 },
  files: { "main.py": "print('hello')", "requirements.txt": "requests==2.1.0\nflask\n# comment\n-r other.txt\n" },
};

export const privateRepo: FixtureRepo = { owner: "fixture-labs", name: "secret-plans", private: true, files: { "README.md": "secret" } };
export const emptyRepo: FixtureRepo = { owner: "fixture-labs", name: "nothing-yet", files: {} };

export const fixtures = [wellKept, middling, neglected, privateRepo, emptyRepo];

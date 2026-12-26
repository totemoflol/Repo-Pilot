import type { AnalysisContext } from "@/lib/analyzers/types";
import { detectFrameworks } from "@/lib/analyzers/testing";
import { FOREIGN_FOLDER, SAMPLE_FOLDER } from "@/lib/scan/key-files";
import type { Report } from "./schema";

const PACKAGES: Record<string, string> = {
  next: "Next.js", react: "React", vue: "Vue", nuxt: "Nuxt", svelte: "Svelte", "@sveltejs/kit": "SvelteKit", "@angular/core": "Angular", astro: "Astro",
  "solid-js": "Solid", express: "Express", fastify: "Fastify", hono: "Hono", "@nestjs/core": "NestJS", electron: "Electron", vite: "Vite", webpack: "webpack",
  esbuild: "esbuild", rollup: "Rollup", tailwindcss: "Tailwind CSS", typescript: "TypeScript", eslint: "ESLint", prettier: "Prettier", "@biomejs/biome": "Biome",
  prisma: "Prisma", "drizzle-orm": "Drizzle ORM", turbo: "Turborepo", nx: "Nx", django: "Django", Django: "Django", flask: "Flask", Flask: "Flask", fastapi: "FastAPI",
  numpy: "NumPy", pandas: "pandas", torch: "PyTorch", tensorflow: "TensorFlow", sqlalchemy: "SQLAlchemy", SQLAlchemy: "SQLAlchemy", pydantic: "Pydantic", ruff: "Ruff",
  tokio: "Tokio", axum: "Axum", "actix-web": "Actix Web", serde: "Serde", clap: "clap", bevy: "Bevy", "github.com/gin-gonic/gin": "Gin",
  "github.com/spf13/cobra": "Cobra", "github.com/labstack/echo/v4": "Echo", "google.golang.org/grpc": "gRPC",
};

const FILES: [RegExp, string][] = [
  [/(?:^|\/)Dockerfile$/, "Docker"],
  [/(?:^|\/)(?:docker-)?compose\.ya?ml$/, "Docker Compose"],
  [/\.tf$/, "Terraform"],
  [/(?:^|\/)Chart\.yaml$/, "Helm"],
  [/^\.github\/workflows\/[^/]+\.ya?ml$/, "GitHub Actions"],
  [/^\.pre-commit-config\.yaml$/, "pre-commit"],
  [/^pnpm-lock\.yaml$/, "pnpm"],
  [/^yarn\.lock$/, "Yarn"],
  [/^bun\.lockb?$/, "Bun"],
  [/^package-lock\.json$/, "npm"],
  [/^uv\.lock$/, "uv"],
  [/^poetry\.lock$/, "Poetry"],
  [/^Cargo\.toml$/, "Cargo"],
  [/^go\.mod$/, "Go modules"],
  [/^Gemfile$/, "Bundler"],
  [/^composer\.json$/, "Composer"],
  [/^pom\.xml$/, "Maven"],
  [/^build\.gradle(?:\.kts)?$/, "Gradle"],
  [/^CMakeLists\.txt$/, "CMake"],
];

export function detectTechnologies(context: AnalysisContext): Report["technologies"] {
  const found = new Map<string, string>();
  const add = (name: string, source: string) => {
    if (!found.has(name)) found.set(name, source);
  };
  for (const { path, parsed } of context.dependencies.manifests) {
    if (!parsed.ok) continue;
    for (const { name } of parsed.value.dependencies) if (Object.hasOwn(PACKAGES, name)) add(PACKAGES[name] ?? name, path);
  }
  for (const framework of detectFrameworks(context)) add(framework.name, framework.path);
  for (const [pattern, name] of FILES) {
    const file = context.tree.files.find(({ path }) => pattern.test(path) && !FOREIGN_FOLDER.test(path) && !SAMPLE_FOLDER.test(path));
    if (file) add(name, file.path);
  }
  return [...found].map(([name, source]) => ({ name, source }));
}

export function languageShares(languages: Record<string, number>): Report["languages"] {
  const total = Object.values(languages).reduce((sum, bytes) => sum + bytes, 0);
  if (total === 0) return [];
  return Object.entries(languages)
    .map(([name, bytes]) => ({ name, percent: Math.round((bytes / total) * 1000) / 10 }))
    .sort((a, b) => b.percent - a.percent)
    .slice(0, 8);
}

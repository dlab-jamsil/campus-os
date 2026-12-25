import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const srcRoot = fileURLToPath(new URL("../src/", import.meta.url));
const main = readFileSync(resolve(srcRoot, "main.tsx"), "utf8");
const lineCount = main.split("\n").length;
const app = readFileSync(resolve(srcRoot, "app/App.tsx"), "utf8");
const appLineCount = app.split("\n").length;
const violations = [];
const directFetchCallPattern = /\b(?:fetch|(?:window|globalThis|self)\s*(?:\?\.|\.)\s*fetch|(?:window|globalThis|self)\s*\[\s*["']fetch["']\s*\])\s*\(/;
const guardedFetchForms = [
  'fetch("/api")',
  'window.fetch("/api")',
  'globalThis.fetch("/api")',
  'self["fetch"]("/api")',
];

if (!guardedFetchForms.every((source) => directFetchCallPattern.test(source))) {
  violations.push("Direct fetch guard does not cover all supported global call forms.");
}

const maxMainLines = 60;
const maxAppLines = 300;
const maxModuleLines = 350;
const maxModuleCharacters = 30000;
const maxGlobalStyleLines = 400;
const maxCssModuleLines = 350;
const minCssModuleCount = 34;

const listSourceFiles = (directory) => readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
  const path = resolve(directory, entry.name);
  if (entry.isDirectory()) return listSourceFiles(path);
  return /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
});

const toSourcePath = (path) => relative(srcRoot, path).split(sep).join("/");
const resolveSourceImport = (file, specifier) => specifier.startsWith(".")
  ? toSourcePath(resolve(dirname(file), specifier))
  : specifier;

const navigation = readFileSync(resolve(srcRoot, "app/navigation.tsx"), "utf8");
const loginPage = readFileSync(resolve(srcRoot, "pages/auth/LoginPage.tsx"), "utf8");
const sessionAccounts = readFileSync(resolve(srcRoot, "entities/session/accounts.ts"), "utf8");
const cssModuleFiles = readdirSync(srcRoot, { recursive: true })
  .filter((file) => typeof file === "string" && file.endsWith(".module.css"))
  .map((file) => resolve(srcRoot, file));
const globalStyleFiles = readdirSync(resolve(srcRoot, "styles"), { recursive: true })
  .filter((file) => typeof file === "string" && file.endsWith(".css") && !file.endsWith(".module.css"))
  .map((file) => resolve(srcRoot, "styles", file));

if (lineCount > maxMainLines) violations.push(`main.tsx is ${lineCount} lines; move new UI into a feature module.`);
if (appLineCount > maxAppLines) violations.push(`app/App.tsx is ${appLineCount} lines; move feature state or UI into its domain module.`);
if (!main.includes("BrowserRouter")) violations.push("main.tsx must keep the application router boundary.");
if (!navigation.includes("pagePaths") || !navigation.includes("getPageFromPath")) violations.push("Page URLs must stay centralized in app/navigation.tsx.");
if (!loginPage.includes("LoginRequestDto") || !app.includes("useSession")) {
  violations.push("Login credentials must flow through the application session boundary, not produce a local role string.");
}
if (!sessionAccounts.includes("import.meta.env.DEV") || !app.includes("import.meta.env.DEV && session.role")) {
  violations.push("Demo credentials and administrator role preview must stay behind the Vite development boundary.");
}
if (existsSync(resolve(srcRoot, "styles.css"))) violations.push("src/styles.css must not return; use the structured global layer or an owning CSS Module.");
if (existsSync(resolve(srcRoot, "styles/compatibility.css"))) violations.push("Compatibility overrides are retired; fix the owning stylesheet instead.");
for (const file of globalStyleFiles) {
  const globalLineCount = readFileSync(file, "utf8").split("\n").length;
  if (globalLineCount > maxGlobalStyleLines) violations.push(`${toSourcePath(file)} is too large (${globalLineCount} lines); split shared CSS by component responsibility.`);
}
if (cssModuleFiles.length < minCssModuleCount) violations.push("CSS Module migration regressed; keep migrated feature styles locally scoped.");
for (const file of cssModuleFiles) {
  const cssModuleSource = readFileSync(file, "utf8");
  const cssModuleLineCount = cssModuleSource.split("\n").length;
  if (cssModuleLineCount > maxCssModuleLines) violations.push(`${toSourcePath(file)} is too large (${cssModuleLineCount} lines); split the feature stylesheet.`);
  if (cssModuleSource.length > maxModuleCharacters) violations.push(`${toSourcePath(file)} is too large (${cssModuleSource.length} characters); split the feature stylesheet.`);
}
if (/typeof\s+(studentDirectory|lessonCollections|placementTests)/.test(main)) {
  violations.push("UI types must use named domain models, not typeof fixture data.");
}
for (const file of listSourceFiles(srcRoot)) {
  const sourcePath = toSourcePath(file);
  const source = readFileSync(file, "utf8");
  const moduleLineCount = source.split("\n").length;
  const imports = [...source.matchAll(/from\s+["']([^"']+)["']/g)].map((match) => resolveSourceImport(file, match[1]));

  if (/^(pages|features)\//.test(sourcePath) && (moduleLineCount > maxModuleLines || source.length > maxModuleCharacters)) {
    violations.push(`${sourcePath} is too large (${moduleLineCount} lines, ${source.length} characters); split its page composition, panels or modals.`);
  }
  if (sourcePath.startsWith("features/") && /Page\.tsx$/.test(sourcePath)) {
    violations.push(`${sourcePath} is route-level UI and belongs under src/pages.`);
  }
  if (!sourcePath.startsWith("shared/api/") && directFetchCallPattern.test(source)) {
    violations.push(`${sourcePath} calls fetch directly; keep transport in shared/api and use a domain repository.`);
  }
  if (sourcePath !== "shared/lib/lazy-with-retry.ts" && /(?<![\w.])(?:React\.)?lazy\s*\(/.test(source)) {
    violations.push(`${sourcePath} calls React.lazy directly; use lazyWithRetry so one failed module request is retried.`);
  }
  if (/^(pages|features)\//.test(sourcePath) && /Dispatch\s*<\s*SetStateAction/.test(source)) {
    violations.push(`${sourcePath} exposes a React state setter; pass a typed async domain command instead.`);
  }

  for (const importedPath of imports) {
    if (/(^|\/)fixtures$/.test(importedPath)) {
      violations.push(`${sourcePath} imports production fixture data: ${importedPath}.`);
    }
    if (sourcePath.startsWith("app/state/") && importedPath.startsWith("features/")) {
      violations.push(`${sourcePath} imports feature UI; move selectors and state logic behind the app state boundary.`);
    }
    if (sourcePath.startsWith("features/") && /^(app|pages)\//.test(importedPath)) {
      violations.push(`${sourcePath} imports the higher layer ${importedPath}.`);
    }
    if (sourcePath.startsWith("features/") && importedPath.startsWith("features/")) {
      const sourceFeature = sourcePath.split("/")[1];
      const importedFeature = importedPath.split("/")[1];
      if (sourceFeature !== importedFeature) violations.push(`${sourcePath} imports another feature: ${importedPath}.`);
    }
    if (sourcePath.startsWith("entities/") && /^(app|pages|features)\//.test(importedPath)) {
      violations.push(`${sourcePath} imports the higher layer ${importedPath}.`);
    }
    if (sourcePath.startsWith("shared/") && /^(app|pages|features|entities)\//.test(importedPath)) {
      violations.push(`${sourcePath} must stay domain-agnostic but imports ${importedPath}.`);
    }
  }
}

if (violations.length) {
  console.error("Architecture guardrails failed:");
  violations.forEach((violation) => console.error(`- ${violation}`));
  process.exit(1);
}

console.log(`Architecture guardrails passed. main.tsx: ${lineCount}/${maxMainLines} lines; app/App.tsx: ${appLineCount}/${maxAppLines} lines.`);

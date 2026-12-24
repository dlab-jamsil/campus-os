/**
 * Mirrors the server's report schema validation (portalreport ReportBlockType.validate) for the local mock API.
 * Returns the first invalid path, as the server does, or null. Synthetic data only.
 */
const sectionFields = new Set(["key", "type", "label", "help", "required", "parentVisible", "config"]);
const configFields: Record<string, string[]> = {
  TEXT: ["maxLength", "placeholder"],
  CLASS_INTRO: [],
  GOAL_LIST: ["allowStudentNote"],
  GOAL_SCORES: ["scale", "passLevel", "showAuto"],
  METRICS: ["metrics"],
  STRENGTHS: ["min", "max"],
  IMPROVEMENTS: ["min", "max"],
  ACHIEVEMENTS: ["allowedKinds"],
  ATTENDANCE: [],
  INTERNAL_NOTE: [],
};
const metrics = new Set(["ATTENDANCE", "LESSON_PROGRESS", "LESSON_ACCURACY", "ASSESSMENT_SCORE", "WORK_COUNT"]);
const achievementKinds = new Set(["WORK", "CERTIFICATION", "CONTEST", "EXTRA"]);

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => !!value && typeof value === "object" && !Array.isArray(value);
const isInteger = (value: unknown, min: number, max: number) => Number.isInteger(value) && (value as number) >= min && (value as number) <= max;

class InvalidSchema extends Error {
  constructor(readonly path: string) { super(path); }
}
const check = (valid: boolean, path: string) => { if (!valid) throw new InvalidSchema(path); };
const fields = (node: Json, allowed: Iterable<string>, path: string) => {
  const names = new Set(allowed);
  for (const name of Object.keys(node)) check(names.has(name), path + name);
};
const choices = (values: unknown, allowed: Set<string>, path: string) => {
  check(Array.isArray(values) && values.length > 0, path);
  const seen = new Set<string>();
  (values as unknown[]).forEach((value, index) => {
    check(typeof value === "string" && allowed.has(value) && !seen.has(value), `${path}[${index}]`);
    seen.add(value as string);
  });
};

function validateConfig(type: string, config: Json, path: string) {
  fields(config, configFields[type], path);
  switch (type) {
    case "TEXT":
      if ("maxLength" in config) check(isInteger(config.maxLength, 1, 3000), path + "maxLength");
      check(!("placeholder" in config) || typeof config.placeholder === "string", path + "placeholder");
      break;
    case "GOAL_LIST":
      check(!("allowStudentNote" in config) || typeof config.allowStudentNote === "boolean", path + "allowStudentNote");
      break;
    case "GOAL_SCORES":
      check(config.scale === "RUBRIC" || config.scale === "PERCENT", path + "scale");
      if (config.scale === "RUBRIC") check(isInteger(config.passLevel, 1, 5), path + "passLevel");
      else check(!("passLevel" in config), path + "passLevel");
      check(!("showAuto" in config) || typeof config.showAuto === "boolean", path + "showAuto");
      break;
    case "METRICS":
      choices(config.metrics, metrics, path + "metrics");
      break;
    case "ACHIEVEMENTS":
      choices(config.allowedKinds, achievementKinds, path + "allowedKinds");
      break;
    case "STRENGTHS":
    case "IMPROVEMENTS": {
      if ("min" in config) check(isInteger(config.min, 0, Number.MAX_SAFE_INTEGER), path + "min");
      const min = Number.isInteger(config.min) ? config.min as number : 0;
      if ("max" in config) check(isInteger(config.max, Math.max(1, min), Number.MAX_SAFE_INTEGER), path + "max");
      break;
    }
    default:
  }
}

function validate(schema: unknown) {
  check(isObject(schema), "schema");
  const root = schema as Json;
  fields(root, ["schemaVersion", "sections"], "schema.");
  check(root.schemaVersion === 1, "schema.schemaVersion");
  check(Array.isArray(root.sections) && root.sections.length > 0, "schema.sections");
  const keys = new Set<string>();
  (root.sections as unknown[]).forEach((section, index) => {
    const path = `schema.sections[${index}].`;
    check(isObject(section), path + "type");
    const block = section as Json;
    fields(block, sectionFields, path);
    check(typeof block.key === "string" && /^[a-z][a-zA-Z0-9]{0,39}$/.test(block.key) && !keys.has(block.key), path + "key");
    keys.add(block.key as string);
    check(typeof block.label === "string" && block.label.trim() !== "" && block.label.length <= 100, path + "label");
    check(!("help" in block) || block.help === null || (typeof block.help === "string" && block.help.length <= 1000), path + "help");
    check(typeof block.required === "boolean", path + "required");
    check(typeof block.parentVisible === "boolean", path + "parentVisible");
    check(typeof block.type === "string" && block.type in configFields, path + "type");
    check(block.type !== "INTERNAL_NOTE" || block.parentVisible === false, path + "parentVisible");
    check(isObject(block.config), path + "config");
    validateConfig(block.type as string, block.config as Json, path + "config.");
  });
}

export function invalidSchemaPath(schema: unknown): string | null {
  try { validate(schema); return null; } catch (error) {
    if (error instanceof InvalidSchema) return error.path;
    throw error;
  }
}

/** Postgres jsonb returns object keys shortest first, then by bytes; arrays keep their order. */
export function asJsonb<T>(value: T): T {
  if (Array.isArray(value)) return value.map(asJsonb) as T;
  if (!isObject(value)) return value;
  const keys = Object.keys(value).sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0));
  return Object.fromEntries(keys.map((key) => [key, asJsonb(value[key])])) as T;
}

/** What the mock stores: labels and help trimmed, then key order as jsonb returns it. */
export function storedSchema<T>(schema: T): T {
  const root = schema as Json;
  const sections = (root.sections as Json[]).map((section) => ({
    ...section,
    label: (section.label as string).trim(),
    ...(typeof section.help === "string" ? { help: section.help.trim() } : {}),
  }));
  return asJsonb({ ...root, sections }) as T;
}

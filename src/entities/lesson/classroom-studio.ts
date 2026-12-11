import type { LessonRequester } from "./api/lesson-material-repository";

export const studioMethods = {
  terminal: "터미널",
  turtle: "터틀",
  pyqt: "PyQt",
  ai: "인공지능",
  streamlit: "Streamlit",
  etc: "기타",
} as const;
export type StudioMethod = keyof typeof studioMethods;
export type Variant = {
  required?: string[];
  optional?: string[];
  planned?: { k: string; t: string }[];
  desc?: string;
  demo?: string;
  starter?: string;
};
export type TemplateDefinition = {
  badge?:string;
  title: string;
  summary?: string;
  scope?: string;
  unlockUnits?: string[];
  features?: string[];
  base?: number;
  order?: number;
  price: number;
  unlockBy?: string[];
  cats: Partial<Record<StudioMethod, Variant>>;
  examples?: string[];
};
export type StudioTemplate = { key: string; definition: TemplateDefinition; version: number };
export type WorkPlan = {
  title: string;
  desc?: string;
  status: "planning" | "making" | "done";
  features: { id: string; text: string; done: boolean }[];
  code: string;
  sketch?: string;
  drawing?: string;
  board?: { texts: object[]; marks: object[] };
  similar?: string;
  unique?: string;
  reason?: string;
  target?: string;
  needs?: string;
  request?: string;
  requests?: { id: string; text: string }[];
};
export type WorkFeedback = {
  replies?: Record<string, string>;
  note?: string;
  required?: string[];
  optional?: string[];
};
export type WorkCard = {
  id: string;
  author: string;
  template: string;
  method: StudioMethod;
  title: string;
  status: string;
  published: boolean;
  updatedAt: string;
};
export type StudioWork = {
  id: string;
  owner: number;
  author: string;
  template: string;
  method: StudioMethod;
  plan: WorkPlan;
  feedback: WorkFeedback | null;
  publication: Partial<WorkPlan> | null;
  version: number;
};
export type UnitGuide = {version:number;afterAttempt:boolean;explanation:string;sampleCode:string;instructorNote:string};
export type ClassroomFonts = {version:number;active:string|null;fonts:{id:string;name:string;mime:string}[]};
export type StudioProfile = { avatar: string | null; pinned: string | null };
export type StudioData = {
  templates: StudioTemplate[];
  unlocked: string[];
  mine: WorkCard[];
  gallery: WorkCard[];
  students: WorkCard[];
  profile: StudioProfile;
  purchases: Record<string, number>;
  earned: number;
  balance: number;
  completedChapters: number[];
};
export type StudioTab = "projects" | "mine" | "gallery" | "badges";
export const studioTabs: StudioTab[] = ["projects", "mine", "gallery", "badges"];
export const studioStatus: Record<string, string> = {
  planning: "기획 중",
  making: "제작 중",
  done: "완성",
};

export function classroomStudio(requester: LessonRequester, collection: string) {
  const base = "/v1/lesson-collections/" + encodeURIComponent(collection) + "/studio";
  const get = async <T>(path: string) => (await requester.request<T>(base + path)).data;
  const write = async <T>(path: string, method: string, body?: object) =>
    (await requester.request<T>(base + path, { method, body })).data;
  const key = encodeURIComponent;
  return {
    guide: (unit:string) => get<UnitGuide>("/units/"+key(unit)+"/guide"),
    saveGuide: (unit:string,guide:UnitGuide) => write<UnitGuide>("/units/"+key(unit)+"/guide","PUT",guide),
    fonts: () => get<ClassroomFonts>("/fonts"),
    fontFile: async (id:string) => (await requester.request<Blob>(base+"/fonts/"+key(id),{responseType:"blob"})).data,
    uploadFont:(version:number,name:string,content:string)=>write<ClassroomFonts>("/fonts","POST",{version,name,content}),
    selectFont:(version:number,active:string|null)=>write<ClassroomFonts>("/fonts","PUT",{version,active}),
    removeFont:(version:number,id:string)=>write<ClassroomFonts>("/fonts/"+key(id)+"?version="+version,"DELETE"),
    load: () => get<StudioData>(""),
    work: (id: string) => get<StudioWork>("/works/" + key(id)),
    start: (id: string, template: string, method: StudioMethod) =>
      write<StudioWork>("/works", "POST", { id, template, method }),
    purchase: (template: string) => write<StudioData>("/purchases/" + key(template), "POST"),
    save: (
      id: string,
      action: "plan" | "feedback" | "publish" | "withdraw",
      version: number,
      data: object,
    ) => write<StudioWork>("/works/" + key(id) + "/" + action, "PUT", { version, data }),
    remove: (id: string, version: number) =>
      write<void>("/works/" + key(id) + "?version=" + version, "DELETE"),
    profile: (profile: StudioProfile) => write<StudioProfile>("/profile", "PUT", profile),
    template: (id: string, version: number, definition: TemplateDefinition) =>
      write<StudioTemplate>("/templates/" + key(id), "PUT", { version, data: definition }),
  };
}
export type StudioApi = ReturnType<typeof classroomStudio>;

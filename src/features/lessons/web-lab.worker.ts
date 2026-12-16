import variant from "@jitl/quickjs-singlefile-browser-release-sync";
import { newQuickJSWASMModuleFromVariant, type QuickJSContext } from "quickjs-emscripten-core";
import type { LabEvent, LabReply, WebExample } from "./web-lab";
import { teachingEnvironment } from "./web-lab-environment";

let vm: QuickJSContext;
let deadline = 0;

// Only strings cross the WASM boundary. No host callbacks, module loader or handles.
function evaluate(source: string) {
  const result = vm.evalCode(source, "lesson.js", { type: "global" });
  if (result.error) {
    const error = result.error.consume(handle => vm.getString(handle));
    throw new Error(error.slice(0, 300));
  }
  return result.value.consume(handle => vm.typeof(handle) === "string" ? vm.getString(handle) : "");
}

async function run(data: LabEvent & { start?: WebExample }): Promise<LabReply> {
  if (data.start) {
    const engine = await newQuickJSWASMModuleFromVariant(variant);
    vm = engine.newContext();
    vm.runtime.setMemoryLimit(8 * 1024 * 1024);
    vm.runtime.setMaxStackSize(256 * 1024);
    vm.runtime.setInterruptHandler(() => performance.now() > deadline);
  }
  deadline = performance.now() + 150;
  if (data.start) {
    evaluate(teachingEnvironment(data.start.controls, data.answers ?? []));
    evaluate(data.start.code);
  }
  const encoded = evaluate("__step(" + JSON.stringify({ index: data.index, values: data.values }) + ")");
  if (encoded.length > 32000) throw new Error("화면에 표시할 내용이 너무 많아요.");
  return { view: JSON.parse(encoded) };
}

self.onmessage = async ({ data }) => {
  try { self.postMessage(await run(data)); }
  catch (error) {
    const reason = error instanceof Error ? error.message : "";
    self.postMessage({ error: /interrupted|memory|stack/i.test(reason)
      ? "실행 시간이나 메모리 한도를 넘었어요. 반복문을 확인하세요." : reason || "실행할 수 없어요. 코드를 확인하세요." });
  }
};

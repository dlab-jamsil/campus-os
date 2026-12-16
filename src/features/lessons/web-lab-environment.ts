import type { Control } from "./web-lab";

// This program runs entirely inside QuickJS. Treat even its returned JSON as untrusted.
export function teachingEnvironment(controls: Control[], answers: string[]) {
  return 'const __step = (() => {' + '\n' +
    'const nodes = ' + JSON.stringify(controls) + ', answers = ' + JSON.stringify(answers) + ';\n' + `
    let message = "", focus = -1, nextId = 0, cursor = 0;
    const store = new Map(), timers = new Map();
    const select = selector => nodes.filter(n => selector === n.tag || selector === "#" + n.id);
    nodes.forEach((node,i) => {
      node.focus = () => { focus = i };
      node.addEventListener = (name, fn) => { node["on" + name] = fn };
    });
    function schedule(fn, delay, repeat) {
      if (timers.size >= 8) throw Error("타이머는 8개까지 사용할 수 있어요.");
      const ms = Math.min(60000, Math.max(100, Number(delay) || 100));
      timers.set(++nextId, {fn, ms, repeat, at:Date.now()+ms});
      return nextId;
    }
    Object.assign(globalThis, {
      document: {
        getElementById: id => nodes.find(n => n.id === id) ?? null,
        querySelectorAll: select,
        querySelector: s => select(s)[0] ?? null
      },
      console: {log: (...args) => { message = args.join(" ") }},
      prompt: () => answers[cursor++] ?? null,
      alert: value => { message = String(value) },
      localStorage: {
        getItem: k => store.get(String(k)) ?? null,
        setItem: (k,v) => store.set(String(k),String(v)),
        removeItem: k => store.delete(String(k)),
        clear: () => store.clear()
      },
      setInterval: (fn,ms) => schedule(fn,ms,true),
      setTimeout: (fn,ms) => schedule(fn,ms,false),
      clearInterval: id => timers.delete(id),
      clearTimeout: id => timers.delete(id)
    });
    return ({index,values}) => {
      focus = -1;
      if (values) nodes.forEach((n,i) => { if (n.tag === "input") n.value = values[i] });
      if (index != null) {
        cursor = 0;
        const node = nodes[index];
        const event = {target:node, currentTarget:node};
        if (node.tag === "button") node.onclick?.(event);
        else node.oninput?.(event);
      }
      for (const [id,t] of [...timers]) {
        if (!timers.has(id) || t.at > Date.now()) continue;
        if (t.repeat) t.at = Date.now()+t.ms;
        else timers.delete(id);
        t.fn();
      }
      const wait = timers.size ? Math.min(...[...timers.values()].map(t=>t.at))-Date.now() : null;
      return JSON.stringify({ controls:nodes.map(n=>({
        textContent:String(n.textContent), value:String(n.value), style:n.style
      })), message, focus, wait });
    };
  })();
  `;
}

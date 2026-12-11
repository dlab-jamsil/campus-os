import { createContext, useContext } from "react";

/** Only error presentation is scoped; clearing it never cancels or retries a mutation. */
export function createCommandFeedback() {
  const errors = new Map<symbol, Error>();
  const listeners = new Set<() => void>();
  let generation = 0;
  const emit = () => listeners.forEach(listener => listener());
  return {
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    get: (key: symbol) => errors.get(key) ?? null,
    generation: () => generation,
    clear: () => { errors.clear(); emit(); },
    reset: () => { generation += 1; errors.clear(); emit(); },
    // A local form owns the recovery message; release only matching global notices.
    handled: (error: unknown) => { for (const [key, value] of errors) if (value === error) errors.delete(key); emit(); },
    remove: (key: symbol) => { errors.delete(key); emit(); },
    fail: (key: symbol, startedIn: number, error: Error) => {
      if (generation !== startedIn) return;
      errors.set(key, error); emit();
    },
  };
}
export const CommandFeedbackContext = createContext<ReturnType<typeof createCommandFeedback> | null>(null);
export const useCommandFeedback = () => useContext(CommandFeedbackContext);

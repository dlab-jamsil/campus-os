import { createContext } from "react";
import type { PermanentDeletionInput } from "../api/permanent-deletion-repository";

export const DeletionContext = createContext<{
  canDelete: boolean;
  canEditLessons: boolean;
  isPending: boolean;
  remove: (input: PermanentDeletionInput) => Promise<unknown>;
} | null>(null);

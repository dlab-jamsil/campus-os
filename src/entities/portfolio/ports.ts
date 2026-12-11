import type { PortfolioAction, PortfolioPage, PortfolioReview, PortfolioSave, PortfolioWork } from "./model";
import type { PortfolioUpload, PortfolioUploadInput } from "./api/media-repository";
type Command<I, O> = { execute: (input: I) => Promise<O>; isPending: boolean; error: Error | null };
export type PortfolioCommands = {
  save: Command<PortfolioSave, PortfolioWork>;
  act: Command<PortfolioAction, PortfolioWork>;
  review: Command<PortfolioReview, PortfolioWork>;
  upload: Command<PortfolioUploadInput, PortfolioUpload>;
};
export type PortfolioQuery = { data: PortfolioPage; isLoading: boolean; error: Error | null; retry: () => void };

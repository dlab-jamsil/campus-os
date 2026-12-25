import path from "node:path";

/**
 * Where a review screenshot is written. Regular test runs write under
 * test-results so they never leave untracked or rewritten files in docs/reviews;
 * `REVIEW_CAPTURE=1` refreshes the committed review set.
 */
export function reviewCapture(relativePath: string) {
  return path.join(process.env.REVIEW_CAPTURE === "1" ? "docs/reviews" : "test-results/review-captures", relativePath);
}

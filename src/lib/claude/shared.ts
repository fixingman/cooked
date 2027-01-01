/** Used by both the browser and the server. */
export const LINK_HEADER = "x-claude-link";

export interface ClaudeProblem {
  /** The first three are for the cook to fix; the others say that Claude, not the recipe, was the problem. */
  code: "claude_link" | "claude_billing" | "claude_limit" | "claude_busy" | "claude_failed";
  error: string;
}

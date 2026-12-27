/** Used by both the browser and the server. */
export const LINK_HEADER = "x-claude-link";

export interface ClaudeProblem {
  code: "claude_link" | "claude_billing" | "claude_limit";
  error: string;
}

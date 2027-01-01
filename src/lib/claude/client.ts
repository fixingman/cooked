import { LINK_HEADER, type ClaudeProblem } from "@/lib/claude/shared";

/** The link to the cook's Claude account. Kept apart from settings; synced as /claude-link.json. */
export interface ClaudeLink {
  /** Proof of the link, made and checked by the server. Kept after unlinking, so linking again reuses it. */
  ticket: string | null;
  active: boolean;
  updatedAt?: string;
}

export const LINK_KEY = "cooked-claude-link";
export const NO_LINK: ClaudeLink = { ticket: null, active: false };
export const PROBLEM_EVENT = "claude-problem";
/** False until the Claude app is set up; then everything works as before. */
export const linkingOffered = !!process.env.NEXT_PUBLIC_CLAUDE_CLIENT_ID;

export function loadLink(): ClaudeLink {
  try {
    return JSON.parse(localStorage.getItem(LINK_KEY) ?? "null") ?? NO_LINK;
  } catch {
    return NO_LINK;
  }
}

/** Also tells the parts of the page that show it (same event as useDropboxSync). */
export function saveLink(change: Omit<ClaudeLink, "updatedAt">): void {
  const next = { ...change, updatedAt: new Date().toISOString() };
  localStorage.setItem(LINK_KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent(`cooked-ls:${LINK_KEY}`, { detail: next }));
}

let refusedWithoutLink: ClaudeProblem | undefined;

/**
 * `fetch` for routes that ask Claude: sends the link along and reports what the cook can fix.
 * `background` = nobody is waiting for it: no message, and no request that is known to be refused.
 */
export async function aiFetch(url: string, init: RequestInit, { background = false } = {}): Promise<Response> {
  const link = loadLink();
  const ticket = link.active ? link.ticket : null;
  if (background && !ticket && refusedWithoutLink) return Response.json(refusedWithoutLink, { status: 402 });

  const headers = new Headers(init.headers);
  if (ticket) headers.set(LINK_HEADER, ticket);
  const res = await fetch(url, { ...init, headers });
  if (res.status !== 402) return res;

  const problem = (await res.clone().json().catch(() => null)) as ClaudeProblem | null;
  if (problem?.code === "claude_link") {
    if (!ticket) refusedWithoutLink = problem;
    else if (loadLink().ticket === ticket) saveLink({ ticket, active: false });
  }
  const fixable = problem?.code === "claude_link" || problem?.code === "claude_billing" || problem?.code === "claude_limit";
  if (fixable && !background) window.dispatchEvent(new CustomEvent(PROBLEM_EVENT, { detail: problem }));
  return res;
}

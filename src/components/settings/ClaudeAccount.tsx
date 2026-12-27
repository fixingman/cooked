"use client";
import { useEffect, useRef, useState } from "react";
import { UserRound } from "lucide-react";
import { ClaudeButton, ClaudeLogo } from "@/components/ui/ClaudeButton";
import { useClaudeLink } from "@/hooks/useClaudeLink";
import { useMounted } from "@/hooks/useMounted";
import { linkingOffered } from "@/lib/claude/client";

const CONSOLE = "https://platform.claude.com/keys/linked-platforms";

/** Settings → AI: whose Claude account the AI runs on. Not there until the Claude app is set up. */
export function ClaudeAccount() {
  return linkingOffered ? <Account /> : null;
}

function Account() {
  const { link, setLink } = useClaudeLink();
  const mounted = useMounted();
  const [asking, setAsking] = useState(false);
  const [unlinking, setUnlinking] = useState(false);
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // Sent here to link (or just back from it): the section is far down the page.
  useEffect(() => {
    if (!mounted || location.hash !== "#claude") return;
    const id = setTimeout(() => box.current?.scrollIntoView({ block: "center" }), 100);
    return () => clearTimeout(id);
  }, [mounted]);
  if (!mounted) return null;

  async function unlink() {
    setUnlinking(true);
    setFailed(false);
    const res = await fetch("/api/claude/unlink", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticket: link.ticket }),
    }).catch(() => null);
    setUnlinking(false);
    setAsking(false);
    if (res?.ok) setLink({ ticket: link.ticket, active: false });
    else setFailed(true);
  }

  return (
    <div ref={box} className="border-t border-parchment-300 py-4">
      <div className="flex items-start gap-3">
        {/* The button carries Claude's logo; once is enough. */}
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${link.active ? "bg-parchment-100" : "bg-saffron-300/40"}`}>
          {link.active ? <ClaudeLogo size={18} /> : <UserRound size={18} className="text-saffron-600" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-ink-900">{link.active ? "Claude account linked" : "Your Claude account"}</p>
          {link.active ? (
            <p className="text-xs text-ink-400 mt-0.5">
              Anthropic bills you for the AI you use here.{" "}
              <a href={CONSOLE} target="_blank" rel="noreferrer" className="text-saffron-600 underline underline-offset-2">See your use and limit</a>
            </p>
          ) : (
            <>
              <p className="text-xs text-ink-400 mt-0.5">
                The AI runs on your own account: you set a monthly limit and pay Anthropic for what you use. It needs a Claude Console account with credit, not a Pro or Max plan.
              </p>
              <form method="post" action="/api/claude/start" className="mt-3">
                {link.ticket && <input type="hidden" name="ticket" value={link.ticket} />}
                <ClaudeButton />
              </form>
            </>
          )}
          {failed && (
            <p className="text-xs text-red-600 mt-2" role="alert">
              Couldn&apos;t unlink. Try again, or unlink Cooked in the Claude Console.
            </p>
          )}
          {link.active && asking && (
            <div className="mt-3">
              <p className="text-sm text-ink-700">Unlink on all your devices? The AI stops working until you link again.</p>
              <div className="flex gap-2 mt-2">
                <button onClick={unlink} disabled={unlinking} className="text-xs font-medium px-3 py-1.5 rounded-lg bg-ink-900 text-parchment-100 disabled:opacity-40">
                  {unlinking ? "Unlinking…" : "Unlink"}
                </button>
                <button onClick={() => setAsking(false)} className="text-xs font-medium px-3 py-1.5 text-ink-500 hover:text-ink-900">Cancel</button>
              </div>
            </div>
          )}
        </div>
        {link.active && !asking && (
          <button onClick={() => setAsking(true)} className="text-xs text-ink-500 hover:text-ink-800 transition-colors px-3 py-1.5 bg-parchment-300 rounded-lg font-medium shrink-0">
            Unlink
          </button>
        )}
      </div>
    </div>
  );
}

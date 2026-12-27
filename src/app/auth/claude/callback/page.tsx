"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { ClaudeLogo } from "@/components/ui/ClaudeButton";
import { useClaudeLink } from "@/hooks/useClaudeLink";

const MESSAGES: Record<string, string> = {
  access_denied: "Nothing was linked. To link, sign in with an account that is an Admin or Billing member of its Claude Console organization.",
  user_profile_already_linked: "This Claude account is already linked to Cooked in another browser. Connect the same Dropbox here, or unlink Cooked in the Claude Console and link again.",
  expired: "That took too long, or the page was opened twice. Start again from Settings.",
  setup: "Claude can't be reached for linking right now. Try again in a few minutes.",
};
const OTHER = "Claude didn't complete the link. Try again from Settings.";

let started = false; // the code works once; React may run the effect twice

export default function ClaudeCallbackPage() {
  const router = useRouter();
  const { setLink } = useClaudeLink();
  const [state, setState] = useState<"loading" | "success" | { error: string }>("loading");

  useEffect(() => {
    if (started) return;
    started = true;
    (async () => {
      const params = new URLSearchParams(window.location.search);
      const fail = (code: string) => setState({ error: MESSAGES[code] ?? OTHER });
      if (params.get("error")) return fail(params.get("error")!);
      try {
        const res = await fetch("/api/claude/finish", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: params.get("code"), state: params.get("state"), iss: params.get("iss") }),
        });
        const data = await res.json();
        if (!res.ok) return fail(data.error);
        setLink({ ticket: data.ticket, active: true });
        setState("success");
        setTimeout(() => router.replace("/settings#claude"), 1800); // long enough for the copy to Dropbox
      } catch {
        fail("");
      }
    })().finally(() => { started = false; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen bg-parchment-100 flex items-center justify-center p-8">
      <div className="flex flex-col items-center gap-4 text-center max-w-xs">
        {state === "loading" ? (
          <>
            <div className="w-14 h-14 bg-parchment-200 rounded-full flex items-center justify-center animate-pulse"><ClaudeLogo size={26} /></div>
            <p className="font-serif text-lg text-ink-900">Linking your Claude account…</p>
          </>
        ) : state === "success" ? (
          <>
            <div className="w-14 h-14 bg-sage-100 rounded-full flex items-center justify-center"><CheckCircle2 size={26} className="text-sage-600" /></div>
            <p className="font-serif text-lg text-ink-900">Claude account linked</p>
            <p className="text-sm text-ink-400">Taking you back to Settings…</p>
          </>
        ) : (
          <>
            <div className="w-14 h-14 bg-red-50 rounded-full flex items-center justify-center"><AlertCircle size={26} className="text-red-500" /></div>
            <p className="font-serif text-lg text-ink-900">Not linked</p>
            <p className="text-sm text-ink-500">{state.error}</p>
            <button onClick={() => router.replace("/settings#claude")} className="mt-2 text-sm text-saffron-600 font-medium">Back to Settings</button>
          </>
        )}
      </div>
    </div>
  );
}

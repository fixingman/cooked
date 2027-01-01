"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { PROBLEM_EVENT } from "@/lib/claude/client";
import type { ClaudeProblem } from "@/lib/claude/shared";

const SHOW_MS = 9_000;
const LINK = "text-saffron-400 font-semibold hover:text-saffron-300 transition-colors shrink-0";

/** Says why the AI didn't answer when the cook can fix it, whichever screen asked. */
export function ClaudeNotice() {
  const [problem, setProblem] = useState<ClaudeProblem | null>(null);

  useEffect(() => {
    const show = (e: Event) => setProblem((e as CustomEvent<ClaudeProblem>).detail);
    window.addEventListener(PROBLEM_EVENT, show);
    return () => window.removeEventListener(PROBLEM_EVENT, show);
  }, []);

  useEffect(() => {
    if (!problem) return;
    const id = setTimeout(() => setProblem(null), SHOW_MS);
    return () => clearTimeout(id);
  }, [problem]);

  return (
    <AnimatePresence>
      {problem && (
        <div className="fixed bottom-24 inset-x-0 z-[60] flex justify-center px-4 pointer-events-none">
          <motion.div
            role="status"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.2 }}
            className="pointer-events-auto flex items-center gap-4 bg-ink-900 text-parchment-100 text-sm px-4 py-2.5 rounded-xl shadow-card-md max-w-sm"
          >
            <span>{problem.error}</span>
            {problem.code === "claude_limit" ? (
              <a href="https://platform.claude.com/spending/spend-limits" target="_blank" rel="noreferrer" className={LINK}>Change limit</a>
            ) : (
              <Link href="/settings#claude" onClick={() => setProblem(null)} className={LINK}>Settings</Link>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

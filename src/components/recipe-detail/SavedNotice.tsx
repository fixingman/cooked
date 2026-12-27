"use client";
import { useEffect, useState } from "react";
import { Check, Cloud } from "lucide-react";
import { useDropboxAuth } from "@/hooks/useDropboxAuth";
import { loadTokens } from "@/lib/dropbox/tokens";
import { forgetJustSaved, wasJustSaved } from "@/lib/saveShared";

/** Shown once, right after saving a recipe from a shared link. Only rendered in the browser. */
export function SavedNotice({ recipeId }: { recipeId: string }) {
  const { connect } = useDropboxAuth();
  const [open, setOpen] = useState(() => wasJustSaved(recipeId));
  const [connected] = useState(() => !!loadTokens());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => forgetJustSaved(), []);

  if (!open) return null;
  return (
    <section aria-label="Recipe saved" className="mt-5 rounded-2xl border border-sage-200 bg-sage-100/60 p-4">
      <p role="status" className="flex items-center gap-2 font-serif font-medium text-ink-900">
        <Check size={16} strokeWidth={2.5} className="shrink-0 text-sage-600" /> Saved to your recipes
      </p>
      {!connected && (
        <p className="mt-1.5 text-sm leading-relaxed text-ink-700">
          No account needed. For now it’s only in this browser, which may clear it if you don’t come back for a while.
          Connect your Dropbox to keep it safe and see it on your other devices.
        </p>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {!connected && (
          <button
            type="button"
            onClick={async () => setError(await connect(window.location.pathname + window.location.search))}
            className="flex items-center gap-1.5 rounded-lg bg-saffron-500 px-3 py-2 text-sm font-semibold text-ink-900"
          >
            <Cloud size={15} /> Connect Dropbox
          </button>
        )}
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-3 py-2 text-sm font-medium text-ink-700">
          {connected ? "OK" : "Not now"}
        </button>
      </div>
    </section>
  );
}

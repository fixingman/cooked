// A log of step timings the user had to correct. It lives in their own Dropbox (/timing-log.json);
// nothing is sent anywhere. Settings copies it as text, which is what improves the AI prompt.
import { formatSpan, type StepFact } from "@/lib/cookPlan";

export type StepTimes = Pick<StepFact, "on" | "off">;
/** Where the wrong timing came from: the AI, our own starter plans, or the reading of the text. */
export type TimingSource = "ai" | "starter" | "text";

export interface TimingFix {
  id: string; // recipe id : step texts : step number, so correcting a step again replaces its entry
  updatedAt?: string;
  deletedAt?: string;
  recipeId: string;
  title: string;
  step: number; // 1-based
  text: string;
  source: TimingSource;
  was: StepTimes;
  now: StepTimes;
  at: string;
  version: string;
}

interface Correction {
  recipeId: string;
  title: string;
  key: string;
  texts: string[];
  source: TimingSource;
  was: StepTimes[];
  now: StepTimes[];
  at: string;
  version: string;
}

export const sameTimes = (a: StepTimes, b: StepTimes) => a.on === b.on && a.off === b.off;

/** Bring the log in line with one recipe's corrections: a step put back as it was leaves the log. */
export function logCorrection(log: TimingFix[], c: Correction): TimingFix[] {
  const prefix = `${c.recipeId}:${c.key}:`;
  const old = new Map(log.filter((e) => e.id.startsWith(prefix)).map((e) => [e.id, e]));
  const entries = c.now.flatMap((now, i): TimingFix[] => {
    const was = c.was[i];
    if (!was || sameTimes(was, now)) return [];
    const id = `${prefix}${i + 1}`;
    const known = old.get(id);
    if (known && sameTimes(known.now, now)) return [known];
    return [{
      id, recipeId: c.recipeId, title: c.title, step: i + 1, text: c.texts[i] ?? "", source: c.source,
      was: { on: was.on, off: was.off }, now: { on: now.on, off: now.off }, at: c.at, version: c.version,
    }];
  });
  return [...entries, ...log.filter((e) => !old.has(e.id))];
}

export function describeTimes({ on, off }: StepTimes): string {
  return `${formatSpan(on)} busy${off ? ` + ${formatSpan(off)} by itself` : ""}`;
}

const SOURCE_NAMES: Record<TimingSource, string> = { ai: "AI", starter: "starter recipe", text: "read from the text" };

/** The log as text to paste somewhere. */
export function formatTimingLog(log: TimingFix[]): string {
  const lines = [...log]
    .sort((a, b) => a.title.localeCompare(b.title) || a.step - b.step)
    .map((e) => [
      `${e.title}, step ${e.step} (${SOURCE_NAMES[e.source]}, v${e.version}, ${new Date(e.at).toLocaleDateString("en-CA")})`,
      `  "${e.text.replace(/\s+/g, " ").trim()}"`,
      `  was: ${describeTimes(e.was)}`,
      `  should be: ${describeTimes(e.now)}`,
    ].join("\n"));
  return [`Cooked: ${log.length} timing fix${log.length !== 1 ? "es" : ""}`, ...lines].join("\n\n");
}

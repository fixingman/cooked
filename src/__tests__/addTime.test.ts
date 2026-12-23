import { describe, expect, it } from "vitest";
import { addTime, newTimer, startTimer, timerRemaining } from "@/lib/cookSession";

describe("+1 min", () => {
  const now = 1_000_000;

  it("extends a running or paused timer", () => {
    const running = addTime(startTimer(newTimer(300), now), 60, now + 10_000);
    expect(timerRemaining(running, now + 10_000)).toBe(350);
    expect(addTime(newTimer(300), 60, now)).toEqual({ total: 300, remaining: 360, endsAt: null });
  });

  it("starts a finished timer again with just the extra minute", () => {
    const done = { total: 300, remaining: 0, endsAt: null };
    expect(addTime(done, 60, now)).toEqual({ total: 300, remaining: 60, endsAt: now + 60_000 });
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STUCK_AFTER_MS, watchTap } from "@/lib/tapGuard";

describe("watchTap", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("reports a tap that never went anywhere, once", () => {
    const stuck = vi.fn();
    watchTap(() => "/recipes", stuck);
    vi.advanceTimersByTime(STUCK_AFTER_MS - 200);
    expect(stuck).not.toHaveBeenCalled();
    vi.advanceTimersByTime(STUCK_AFTER_MS);
    expect(stuck).toHaveBeenCalledTimes(1);
  });

  it("stays quiet when the page opened and you came straight back", () => {
    const stuck = vi.fn();
    let href = "/recipes";
    watchTap(() => href, stuck);
    href = "/recipe?slug=a";
    vi.advanceTimersByTime(400);
    href = "/recipes";
    vi.advanceTimersByTime(STUCK_AFTER_MS * 2);
    expect(stuck).not.toHaveBeenCalled();
  });

  it("can be called off", () => {
    const stuck = vi.fn();
    watchTap(() => "/recipes", stuck)();
    vi.advanceTimersByTime(STUCK_AFTER_MS * 2);
    expect(stuck).not.toHaveBeenCalled();
  });
});

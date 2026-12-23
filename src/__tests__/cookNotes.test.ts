import { describe, expect, it } from "vitest";
import { lastNote } from "@/lib/cookNotes";

const cook = (cookedAt: string, notes?: string, recipeId = "r") => ({ recipeId, cookedAt, notes });

describe("lastNote", () => {
  it("takes the newest written note for this recipe", () => {
    const history = [cook("2026-01-01", "old"), cook("2026-03-01", " "), cook("2026-02-01", "Less salt "), cook("2026-04-01", "other", "x")];
    expect(lastNote(history, "r")).toBe("Less salt");
    expect(lastNote([cook("2026-01-01")], "r")).toBeUndefined();
  });
});

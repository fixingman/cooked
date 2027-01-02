import { expect, it } from "vitest";
import { shortCredit } from "@/lib/photoCredit";

const url = "https://example.com";

it("shows only who took a stock photo and where it is from", () => {
  expect(shortCredit({ url, text: "Photo by Rachel Claire on Pexels (https://pexafy.com/legal/licenses/#pexels)" })).toEqual({ name: "Rachel Claire · Pexels" });
  expect(shortCredit({ url, text: "Photo by Jo on Unsplash" })).toEqual({ name: "Jo · Unsplash" });
});

it("keeps the author and the named licence of a Wikimedia photo", () => {
  expect(shortCredit({ url, licenseUrl: url, text: "E4024 · Wikimedia Commons · CC BY-SA 4.0" })).toEqual({ name: "E4024", license: "CC BY-SA 4.0" });
});

it("leaves other credits as they are", () => {
  expect(shortCredit({ url, licenseUrl: url, text: "Someone" })).toEqual({ name: "Someone", license: "License" });
});

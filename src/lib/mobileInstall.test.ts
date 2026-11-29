import { describe, expect, it } from "vitest";
import { canOfferInstall, isAppleMobile, isMobileDevice } from "./mobileInstall";

describe("mobile home-screen installation", () => {
  it("recognizes phones and tablets but not desktop computers", () => {
    expect(isMobileDevice("Android", 5)).toBe(true);
    expect(isMobileDevice("iPhone", 5)).toBe(true);
    expect(isMobileDevice("iPad", 5)).toBe(true);
    expect(isMobileDevice("Macintosh", 5)).toBe(true);
    expect(isMobileDevice("Macintosh", 0)).toBe(false);
    expect(isMobileDevice("Windows NT", 0)).toBe(false);
  });
  it("uses Apple instructions for iPhone and desktop-mode iPad", () => {
    expect(isAppleMobile("iPhone", 5)).toBe(true);
    expect(isAppleMobile("Macintosh", 5)).toBe(true);
    expect(isAppleMobile("Android", 5)).toBe(false);
  });
  it("does not interrupt client forms, payment or OAuth", () => {
    for (const path of ["/book/token", "/group/token", "/therapist/slug", "/agreement/token", "/checkout", "/~oauth", "/.lovable/oauth/consent"]) {
      expect(canOfferInstall(path)).toBe(false);
    }
    expect(canOfferInstall("/calendar")).toBe(true);
    expect(canOfferInstall("/groups/123")).toBe(true);
    expect(canOfferInstall("/uk/")).toBe(true);
  });
});
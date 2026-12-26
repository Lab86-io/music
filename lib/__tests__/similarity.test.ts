import { describe, expect, it } from "vitest";
import {
  artistMatches,
  cleanText,
  isTributeArtist,
  matchConfidence,
  removeFeaturingArtists,
  stripVersionInfo,
} from "../similarity";

describe("text cleanup", () => {
  it("keeps titles in other scripts apart", () => {
    expect(cleanText("夜に駆ける")).not.toBe(cleanText("群青"));
    expect(cleanText("Beyoncé")).toBe("beyonce");
    expect(cleanText("÷")).toBe("÷");
  });

  it("removes guests without cutting into words", () => {
    expect(removeFeaturingArtists("Song (feat. Someone)")).toBe("Song");
    expect(removeFeaturingArtists("Left Behind")).toBe("Left Behind");
    expect(removeFeaturingArtists("Dancing with Myself")).toBe("Dancing with Myself");
  });

  it("removes remaster notes", () => {
    expect(stripVersionInfo("Under Pressure - 2011 Remaster")).toBe("Under Pressure");
    expect(stripVersionInfo("Under Pressure - Remastered 2011")).toBe("Under Pressure");
  });
});

describe("artist checks", () => {
  it("tells a guest from a tribute act", () => {
    expect(isTributeArtist("Queen, David Bowie", "Queen")).toBe(false);
    expect(isTributeArtist("Queen Tribute Band", "Queen")).toBe(true);
  });

  it("accepts a name written in another script", () => {
    expect(artistMatches("宇多田ヒカル", "Hikaru Utada")).toBe(true);
    expect(artistMatches("Queen", "Karaoke Kings")).toBe(false);
  });
});

describe("matchConfidence", () => {
  const source = { name: "Northern Lights", artist: "The Harbour", duration: 240_000 };
  const score = (candidate: Partial<typeof source>) =>
    matchConfidence(source, { ...source, ...candidate });

  it("is sure about the same recording, remastered or not", () => {
    expect(score({})).toBe(100);
    expect(score({ name: "Northern Lights - 2011 Remaster" })).toBe(100);
  });

  it("isn't sure enough about another version or a cover", () => {
    expect(score({ name: "Northern Lights (Live)" })).toBeLessThan(65);
    expect(score({ name: "Northern Lights (Club Remix)" })).toBeLessThan(65);
    expect(score({ artist: "The Harbour Tribute Band" })).toBeLessThan(65);
    expect(score({ artist: "Someone Else" })).toBeLessThan(65);
  });

  it("only matches a remix with the same remix", () => {
    const remix = { name: "Lights (Anna Remix)", artist: "The Harbour" };
    expect(matchConfidence(remix, remix)).toBe(100);
    const named = (name: string) => matchConfidence(remix, { ...remix, name });
    expect(named("Lights (Zorro Club Remix)")).toBeLessThan(65);
    expect(named("Lights (Annie Remix)")).toBeLessThan(65);
    expect(named("Lights - Anna Remix")).toBe(100);
    expect(named("Lights (DJ Anna Remix)")).toBeGreaterThanOrEqual(70);
  });

  it("still scores by title when the artist is unknown", () => {
    expect(matchConfidence({ name: "Northern Lights", artist: "" }, source)).toBe(100);
  });
});

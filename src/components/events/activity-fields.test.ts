import { describe, expect, it } from "vitest";
import { draftToProfile, profileToDraft } from "./ActivityFields";
import { profileSchema } from "../../lib/activity";

describe("audience form <-> stored profile", () => {
  it("turns an empty form into all-unknown values the server accepts", () => {
    const profile = draftToProfile(profileToDraft(null), "");
    expect(Object.values(profile).every((v) => v === null)).toBe(true);
    expect(profileSchema.safeParse(profile).success).toBe(true);
  });
  it("keeps zero distinct from unknown and round-trips selections", () => {
    const draft = {
      ...profileToDraft(null),
      participants: "0",
      spectators: "",
      ageGroups: ["13-17", "18-24"],
      audienceTypes: ["athletes", "sports staff"],
      origins: ["local"],
      travelRequired: "no" as const,
      format: "hybrid",
      city: " Montréal ",
    };
    const profile = draftToProfile(draft, "Stade Olympique");
    expect(profile).toMatchObject({
      participants: 0, spectators: null, travelRequired: false, format: "hybrid",
      city: "Montréal", venue: "Stade Olympique", audienceTypes: ["athletes", "sports staff"],
    });
    expect(profileSchema.safeParse(profile).success).toBe(true);
    expect(profileToDraft(profile)).toMatchObject({ participants: "0", spectators: "", travelRequired: "no", city: "Montréal" });
  });
});

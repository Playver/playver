import { describe, expect, it } from "vitest";
import { clearAudience, clearDetails, draftToProfile, hasAudience, hasDetails, profileToDraft } from "./ActivityFields";
import { activityInfoRows } from "./ActivityInfo";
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

describe("optional add-on sections", () => {
  it("opens only when the group already has values", () => {
    const empty = profileToDraft(null);
    expect(hasDetails(empty)).toBe(false);
    expect(hasAudience(empty)).toBe(false);
    expect(hasDetails(profileToDraft({ city: "Montréal" }))).toBe(true);
    expect(hasAudience(profileToDraft({ city: "Montréal" }))).toBe(false);
    expect(hasAudience(profileToDraft({ ageGroups: ["13-17"] }))).toBe(true);
    expect(hasAudience(profileToDraft({ travelRequired: false }))).toBe(true);
  });

  it("removing a group clears only that group back to unknown", () => {
    const d = profileToDraft({ city: "Montréal", competitionLevel: "AA", participants: 40, origins: ["local"] });
    const noDetails = draftToProfile(clearDetails(d), "Arena");
    expect(noDetails.city).toBeNull();
    expect(noDetails.competitionLevel).toBeNull();
    expect(noDetails.participants).toBe(40);
    const noAudience = draftToProfile(clearAudience(d), "Arena");
    expect(noAudience.participants).toBeNull();
    expect(noAudience.origins).toBeNull();
    expect(noAudience.city).toBe("Montréal");
  });
});

describe("public activity info", () => {
  const t = (k: string) => k;
  it("shows only filled values, never unknown ones", () => {
    expect(activityInfoRows(null, t)).toEqual([]);
    expect(activityInfoRows({ participants: null, travelRequired: null }, t)).toEqual([]);
    const rows = activityInfoRows(
      { competitionLevel: "AA", city: "Montréal", province: "QC", participants: 0, travelRequired: false },
      t,
    );
    expect(rows.map((r) => r.key)).toEqual(["level", "place", "participants", "travel"]);
    expect(rows.find((r) => r.key === "place")?.value).toBe("Montréal, QC");
    expect(rows.find((r) => r.key === "travel")?.value).toBe("no");
  });
});

import { z } from "zod";

const label = z.string().trim().min(1).max(200);
const multiple = <T extends string>(choices: [T, ...T[]]) =>
  z
    .array(z.enum(choices))
    .min(1)
    .max(choices.length)
    .refine(
      (values) => new Set(values).size === values.length,
      "Duplicate selection",
    )
    .nullish();
const estimate = z.int().nonnegative().nullish();

// Strict keys prevent free-form participant records entering aggregate audience data.
export const profileSchema = z.strictObject({
  competitionLevel: label.nullish(),
  format: z.enum(["in-person", "online", "hybrid"]).nullish(),
  country: label.nullish(),
  province: label.nullish(),
  city: label.nullish(),
  venue: label.nullish(),
  coordinates: z
    .strictObject({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    })
    .nullish(),
  participants: estimate,
  spectators: estimate,
  audienceTypes: multiple([
    "athletes",
    "coaches",
    "parents",
    "spectators",
    "officials",
    "volunteers",
    "sports staff",
  ]),
  ageGroups: multiple([
    "0-12",
    "13-17",
    "18-24",
    "25-34",
    "35-44",
    "45-54",
    "55-64",
    "65+",
  ]),
  origins: multiple([
    "local",
    "regional",
    "provincial",
    "national",
    "international",
  ]),
  travelRequired: z.boolean().nullish(),
  overnightStays: estimate,
});
const registration = z.discriminatedUnion("mode", [
  z.strictObject({ mode: z.literal("none") }),
  z.strictObject({
    mode: z.literal("external"),
    url: z.url({ protocol: /^https?$/ }).max(2048),
  }),
  z.strictObject({ mode: z.literal("playver") }),
]);
export const settingsSchema = z.strictObject({
  profile: profileSchema.default({}),
  registration: registration.default({ mode: "none" }),
  // Only draft/scheduled are set by organizers. Ongoing and completed follow
  // from the dates; cancelled goes through cancelEvent (refunds, emails).
  lifecycle: z.enum(["draft", "scheduled"]).default("draft"),
});
// What the organizer create/edit form sends: the activity settings plus the
// publication choice. New activities are private unless published.
export const formSettingsSchema = settingsSchema.extend({
  visibility: z.enum(["public", "private"]).default("private"),
});
export type ActivityProfile = z.output<typeof profileSchema>;
export type ActivityRegistration = z.output<typeof registration>;
export type ActivityFormSettings = z.input<typeof formSettingsSchema>;

const recurrence = z
  .strictObject({
    daysOfWeek: z
      .array(
        z.enum([
          "monday",
          "tuesday",
          "wednesday",
          "thursday",
          "friday",
          "saturday",
          "sunday",
        ]),
      )
      .min(1)
      .max(7),
    startDate: z.iso.date(),
    endDate: z.iso.date(),
  })
  .refine((r) => r.startDate <= r.endDate, "Invalid recurrence dates");
// Event times are stored as local wall-clock timestamps (no time zone), like
// the existing event form sends them. An explicit offset or "Z" would be
// silently dropped by Postgres and shift the event, so reject it.
const dateTime = z.iso.datetime({ local: true, offset: false }).refine(
  (v) => !/(z|[+-]\d{2}:?\d{2})$/i.test(v),
  "Use a local date-time without a time zone, e.g. 2027-03-01T10:00",
);
const details = z.strictObject({
  title: label,
  sport: label,
  eventType: z.enum([
    "Game",
    "Tournament",
    "League",
    "Training Session",
    "Camp",
    "Fitness Class",
    "Program",
    "Other",
    "Pickup Game",
    "Training / Practice",
    "Activity",
    "Tryouts",
    "Camps",
    "Community",
    "Galas",
  ]),
  location: label.optional(),
  description: z.string().max(20000).optional(),
  startDateTime: dateTime,
  endDateTime: dateTime,
  recurrenceRule: recurrence.nullish(),
});
export const newActivity = details
  .extend({
    ...settingsSchema.shape,
    registrationMode: z.enum(["individual", "team"]).optional(),
    capacity: z.int().positive().optional(),
    maxPlayersPerTeam: z.int().positive().optional(),
  })
  .refine(
    (d) => Date.parse(d.startDateTime) <= Date.parse(d.endDateTime),
    "Invalid schedule",
  )
  .refine(
    (d) =>
      d.registration.mode === "playver" ||
      (!d.registrationMode && !d.capacity && !d.maxPlayersPerTeam),
    "Playver registration disabled",
  )
  .refine(
    (d) => !d.maxPlayersPerTeam || d.registrationMode === "team",
    "Team registration required",
  );
export const activityPatch = details
  .partial()
  .extend({
    profile: profileSchema.optional(),
    registration: registration.optional(),
    lifecycle: settingsSchema.shape.lifecycle.unwrap().optional(),
    visibility: z.enum(["private", "public"]).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, "Empty update");

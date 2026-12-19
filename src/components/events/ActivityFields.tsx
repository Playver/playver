"use client";
// Activity-specific parts of CreateEventForm (ActiveCollab 213): activity
// type list, audience estimates, how people register, and publication.
// Values map 1:1 onto src/lib/activity.ts (validated again on the server).
import type { ActivityProfile } from "@/lib/activity";

type T = (key: string, values?: Record<string, string | number>) => string;

// Stored value (English, as before) -> translation key. Legacy values that
// existing events still carry stay selectable when editing those events.
export const ACTIVITY_TYPES = [
  { value: "Game", key: "typeGame" },
  { value: "Tournament", key: "typeTournament" },
  { value: "League", key: "typeLeague" },
  { value: "Training Session", key: "typeTrainingSession" },
  { value: "Camp", key: "typeCamp" },
  { value: "Fitness Class", key: "typeFitnessClass" },
  { value: "Program", key: "typeProgram" },
  { value: "Other", key: "typeOther" },
] as const;

export const AUDIENCE_TYPES = ["athletes", "coaches", "parents", "spectators", "officials", "volunteers", "sports staff"] as const;
export const AGE_GROUPS = ["0-12", "13-17", "18-24", "25-34", "35-44", "45-54", "55-64", "65+"] as const;
export const ORIGINS = ["local", "regional", "provincial", "national", "international"] as const;
export const FORMATS = ["in-person", "online", "hybrid"] as const;

export type RegistrationMethod = "none" | "external" | "playver";

// Form-side draft of the audience profile: strings for inputs, "" = unknown.
export type ProfileDraft = {
  competitionLevel: string;
  format: string;
  country: string;
  province: string;
  city: string;
  participants: string;
  spectators: string;
  audienceTypes: string[];
  ageGroups: string[];
  origins: string[];
  travelRequired: "" | "yes" | "no";
  overnightStays: string;
};

export function profileToDraft(profile?: ActivityProfile | null): ProfileDraft {
  const p = profile ?? {};
  return {
    competitionLevel: p.competitionLevel ?? "",
    format: p.format ?? "",
    country: p.country ?? "",
    province: p.province ?? "",
    city: p.city ?? "",
    participants: p.participants != null ? String(p.participants) : "",
    spectators: p.spectators != null ? String(p.spectators) : "",
    audienceTypes: p.audienceTypes ?? [],
    ageGroups: p.ageGroups ?? [],
    origins: p.origins ?? [],
    travelRequired: p.travelRequired == null ? "" : p.travelRequired ? "yes" : "no",
    overnightStays: p.overnightStays != null ? String(p.overnightStays) : "",
  };
}

// Unknown stays unknown: empty inputs become null, never a guessed value.
export function draftToProfile(d: ProfileDraft, venue: string): ActivityProfile {
  const text = (v: string) => (v.trim() ? v.trim() : null);
  const count = (v: string) => (v.trim() === "" ? null : Math.max(0, Math.floor(Number(v))));
  const list = <V extends string>(v: string[]) => (v.length ? (v as V[]) : null);
  return {
    competitionLevel: text(d.competitionLevel),
    format: (d.format || null) as ActivityProfile["format"],
    country: text(d.country),
    province: text(d.province),
    city: text(d.city),
    venue: text(venue),
    participants: count(d.participants),
    spectators: count(d.spectators),
    audienceTypes: list<(typeof AUDIENCE_TYPES)[number]>(d.audienceTypes),
    ageGroups: list<(typeof AGE_GROUPS)[number]>(d.ageGroups),
    origins: list<(typeof ORIGINS)[number]>(d.origins),
    travelRequired: d.travelRequired === "" ? null : d.travelRequired === "yes",
    overnightStays: count(d.overnightStays),
  };
}

// Optional add-on groups: "details" (level, format, city/province/country)
// and "audience" (estimates and travel). Each opens with an "Add" button like
// Categories and Agenda, and removing it clears its values back to unknown.
const DETAIL_KEYS = ["competitionLevel", "format", "city", "province", "country"] as const;
const AUDIENCE_KEYS = ["participants", "spectators", "audienceTypes", "ageGroups", "origins", "travelRequired", "overnightStays"] as const;

function filled(v: string | string[]) {
  return Array.isArray(v) ? v.length > 0 : v.trim() !== "";
}

export function hasDetails(d: ProfileDraft) {
  return DETAIL_KEYS.some((k) => filled(d[k]));
}

export function hasAudience(d: ProfileDraft) {
  return AUDIENCE_KEYS.some((k) => filled(d[k]));
}

export function clearDetails(d: ProfileDraft): ProfileDraft {
  return { ...d, competitionLevel: "", format: "", city: "", province: "", country: "" };
}

export function clearAudience(d: ProfileDraft): ProfileDraft {
  return { ...d, participants: "", spectators: "", audienceTypes: [], ageGroups: [], origins: [], travelRequired: "", overnightStays: "" };
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
        active ? "bg-[#e21d12] text-white border-[#e21d12]" : "bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400"
      }`}
    >
      {children}
    </button>
  );
}

function Label({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-sm font-semibold text-zinc-700">{children}</span>
      {hint && <span className="text-xs text-zinc-400">{hint}</span>}
    </div>
  );
}

function toggle(list: string[], value: string) {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export function AudienceFields({
  draft,
  onChange,
  inputClass,
  t,
}: {
  draft: ProfileDraft;
  onChange: (next: ProfileDraft) => void;
  inputClass: string;
  t: T;
}) {
  const set = <K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) => onChange({ ...draft, [key]: value });
  return (
    <>
      <p className="text-xs text-zinc-400 -mt-2">{t("audienceHint")}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="flex flex-col gap-1.5">
          <Label>{t("audienceParticipants")}</Label>
          <input type="number" min="0" value={draft.participants} onChange={(e) => set("participants", e.target.value)} placeholder={t("unknownPlaceholder")} className={inputClass} />
        </label>
        <label className="flex flex-col gap-1.5">
          <Label>{t("audienceSpectators")}</Label>
          <input type="number" min="0" value={draft.spectators} onChange={(e) => set("spectators", e.target.value)} placeholder={t("unknownPlaceholder")} className={inputClass} />
        </label>
      </div>
      <div className="flex flex-col gap-2">
        <Label hint={t("selectAllThatApply")}>{t("audienceTypes")}</Label>
        <div className="flex flex-wrap gap-2">
          {AUDIENCE_TYPES.map((v) => (
            <Chip key={v} active={draft.audienceTypes.includes(v)} onClick={() => set("audienceTypes", toggle(draft.audienceTypes, v))}>
              {t(`audienceType_${v.replace(" ", "_")}`)}
            </Chip>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label hint={t("selectAllThatApply")}>{t("audienceAgeGroups")}</Label>
        <div className="flex flex-wrap gap-2">
          {AGE_GROUPS.map((v) => (
            <Chip key={v} active={draft.ageGroups.includes(v)} onClick={() => set("ageGroups", toggle(draft.ageGroups, v))}>
              {v === "65+" ? "65+" : v.replace("-", "–")}
            </Chip>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label hint={t("selectAllThatApply")}>{t("audienceOrigins")}</Label>
        <div className="flex flex-wrap gap-2">
          {ORIGINS.map((v) => (
            <Chip key={v} active={draft.origins.includes(v)} onClick={() => set("origins", toggle(draft.origins, v))}>
              {t(`audienceOrigin_${v}`)}
            </Chip>
          ))}
        </div>
      </div>
      <div className="pt-1 border-t border-zinc-100 flex flex-col gap-4">
        <p className="text-xs font-bold text-zinc-500 uppercase tracking-wide pt-3">{t("commercialContext")}</p>
        <div className="flex flex-col gap-2">
          <Label>{t("travelRequired")}</Label>
          <div className="flex gap-2">
            {(["", "yes", "no"] as const).map((v) => (
              <Chip key={v || "unknown"} active={draft.travelRequired === v} onClick={() => set("travelRequired", v)}>
                {v === "" ? t("unknown") : v === "yes" ? t("yes") : t("no")}
              </Chip>
            ))}
          </div>
        </div>
        <label className="flex flex-col gap-1.5">
          <Label>{t("overnightStays")}</Label>
          <input type="number" min="0" value={draft.overnightStays} onChange={(e) => set("overnightStays", e.target.value)} placeholder={t("unknownPlaceholder")} className={inputClass} />
        </label>
      </div>
    </>
  );
}

export function RegistrationMethodPicker({
  value,
  onChange,
  externalUrl,
  onExternalUrlChange,
  locked,
  inputClass,
  t,
}: {
  value: RegistrationMethod;
  onChange: (v: RegistrationMethod) => void;
  externalUrl: string;
  onExternalUrlChange: (v: string) => void;
  locked: boolean;
  inputClass: string;
  t: T;
}) {
  return (
    <div className="flex flex-col gap-3">
      <Label hint={locked ? t("registrationMethodLocked") : undefined}>{t("registrationMethodLabel")}</Label>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {(["playver", "external", "none"] as const).map((m) => {
          const disabled = locked && m !== "playver";
          return (
            <button
              key={m}
              type="button"
              disabled={disabled}
              onClick={() => onChange(m)}
              className={`text-left p-3 rounded-lg border transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                value === m ? "border-[#e21d12] bg-red-50" : "border-zinc-200 bg-white hover:border-zinc-400"
              }`}
            >
              <p className={`text-sm font-semibold ${value === m ? "text-[#e21d12]" : "text-zinc-700"}`}>{t(`registrationMethod_${m}`)}</p>
              <p className="text-xs text-zinc-400 mt-0.5">{t(`registrationMethod_${m}_hint`)}</p>
            </button>
          );
        })}
      </div>
      {value === "external" && (
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold text-zinc-700">
            {t("externalUrlLabel")} <span className="text-[#e21d12]">*</span>
          </span>
          <input type="url" value={externalUrl} onChange={(e) => onExternalUrlChange(e.target.value)} placeholder="https://" className={inputClass} />
        </label>
      )}
    </div>
  );
}

export function VisibilityPicker({
  value,
  onChange,
  t,
}: {
  value: "public" | "private";
  onChange: (v: "public" | "private") => void;
  t: T;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      {(["public", "private"] as const).map((v) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          aria-pressed={value === v}
          className={`text-left p-3 rounded-lg border transition-colors ${
            value === v ? "border-[#e21d12] bg-red-50" : "border-zinc-200 bg-white hover:border-zinc-400"
          }`}
        >
          <p className={`text-sm font-semibold ${value === v ? "text-[#e21d12]" : "text-zinc-700"}`}>{t(`visibility_${v}`)}</p>
          <p className="text-xs text-zinc-400 mt-0.5">{t(`visibility_${v}_hint`)}</p>
        </button>
      ))}
    </div>
  );
}

export function ActivityDetailsFields({
  draft,
  onChange,
  inputClass,
  t,
}: {
  draft: ProfileDraft;
  onChange: (next: ProfileDraft) => void;
  inputClass: string;
  t: T;
}) {
  const set = <K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) => onChange({ ...draft, [key]: value });
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="flex flex-col gap-1.5">
          <Label>{t("competitionLevelLabel")}</Label>
          <input type="text" value={draft.competitionLevel} onChange={(e) => set("competitionLevel", e.target.value)} placeholder={t("competitionLevelPlaceholder")} className={inputClass} />
        </label>
        <label className="flex flex-col gap-1.5">
          <Label>{t("formatLabel")}</Label>
          <select value={draft.format} onChange={(e) => set("format", e.target.value)} className={inputClass}>
            <option value="">{t("unknown")}</option>
            {FORMATS.map((f) => <option key={f} value={f}>{t(`format_${f.replace("-", "_")}`)}</option>)}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <label className="flex flex-col gap-1.5">
          <Label>{t("cityLabel")}</Label>
          <input type="text" value={draft.city} onChange={(e) => set("city", e.target.value)} className={inputClass} />
        </label>
        <label className="flex flex-col gap-1.5">
          <Label>{t("provinceLabel")}</Label>
          <input type="text" value={draft.province} onChange={(e) => set("province", e.target.value)} className={inputClass} />
        </label>
        <label className="flex flex-col gap-1.5">
          <Label>{t("countryLabel")}</Label>
          <input type="text" value={draft.country} onChange={(e) => set("country", e.target.value)} className={inputClass} />
        </label>
      </div>
    </>
  );
}

// Draft vs ready, independent of who can see the activity.
export function StatusPicker({
  value,
  onChange,
  t,
}: {
  value: "draft" | "scheduled";
  onChange: (v: "draft" | "scheduled") => void;
  t: T;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      {(["scheduled", "draft"] as const).map((v) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          aria-pressed={value === v}
          className={`text-left p-3 rounded-lg border transition-colors ${
            value === v ? "border-[#e21d12] bg-red-50" : "border-zinc-200 bg-white hover:border-zinc-400"
          }`}
        >
          <p className={`text-sm font-semibold ${value === v ? "text-[#e21d12]" : "text-zinc-700"}`}>{t(`status_${v}`)}</p>
          <p className="text-xs text-zinc-400 mt-0.5">{t(`status_${v}_hint`)}</p>
        </button>
      ))}
    </div>
  );
}

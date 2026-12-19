// Public "About this activity" card (ActiveCollab 213): the optional
// activity details and audience estimates the organizer filled in. Only
// filled values are shown; unknown values are left out, never guessed.
// Aggregate estimates only, so nothing here identifies a person.
import type { ActivityProfile } from "@/lib/activity";

type T = (key: string) => string;

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs font-bold uppercase tracking-wide text-zinc-400">{label}</dt>
      <dd className="text-sm font-semibold text-zinc-800">{children}</dd>
    </div>
  );
}

function Pills({ items }: { items: string[] }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {items.map((i) => (
        <span key={i} className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-semibold text-zinc-700">{i}</span>
      ))}
    </span>
  );
}

export function activityInfoRows(p: ActivityProfile | null | undefined, t: T) {
  if (!p) return [];
  const rows: { key: string; label: string; value: React.ReactNode }[] = [];
  const add = (key: string, label: string, value: React.ReactNode) => rows.push({ key, label, value });
  if (p.competitionLevel) add("level", t("competitionLevelLabel"), p.competitionLevel);
  if (p.format) add("format", t("formatLabel"), t(`format_${p.format.replace("-", "_")}`));
  const place = [p.city, p.province, p.country].filter(Boolean).join(", ");
  if (place) add("place", t("placeLabel"), place);
  if (p.participants != null) add("participants", t("audienceParticipants"), p.participants.toLocaleString());
  if (p.spectators != null) add("spectators", t("audienceSpectators"), p.spectators.toLocaleString());
  if (p.audienceTypes?.length)
    add("types", t("audienceTypes"), <Pills items={p.audienceTypes.map((v) => t(`audienceType_${v.replace(" ", "_")}`))} />);
  if (p.ageGroups?.length) add("ages", t("audienceAgeGroups"), <Pills items={p.ageGroups.map((v) => v.replace("-", "–"))} />);
  if (p.origins?.length)
    add("origins", t("audienceOrigins"), <Pills items={p.origins.map((v) => t(`audienceOrigin_${v}`))} />);
  if (p.travelRequired != null) add("travel", t("travelRequired"), p.travelRequired ? t("yes") : t("no"));
  if (p.overnightStays != null) add("stays", t("overnightStays"), p.overnightStays.toLocaleString());
  return rows;
}

export default function ActivityInfo({
  profile,
  title,
  t,
  className = "",
}: {
  profile: ActivityProfile | null | undefined;
  title: string;
  t: T;
  className?: string;
}) {
  const rows = activityInfoRows(profile, t);
  if (rows.length === 0) return null;
  return (
    <section className={`rounded-2xl ${className} border border-zinc-200 bg-white p-5 sm:p-6`}>
      <h2 className="mb-4 text-lg font-extrabold text-zinc-950">{title}</h2>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((r) => (
          <Row key={r.key} label={r.label}>{r.value}</Row>
        ))}
      </dl>
    </section>
  );
}

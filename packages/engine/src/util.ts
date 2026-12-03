/** Jour entier (jours depuis 1970-01-01 UTC) d'une date AAAA-MM-JJ. */
export function dayOf(isoDate: string): number {
  const y = Number(isoDate.slice(0, 4));
  const m = Number(isoDate.slice(5, 7));
  const d = Number(isoDate.slice(8, 10));
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function isoOfDay(day: number): string {
  return new Date(day * 86_400_000).toISOString().slice(0, 10);
}

/** 0 = dimanche … 6 = samedi */
export function weekdayOfDay(day: number): number {
  return (((day + 4) % 7) + 7) % 7;
}

/** Hash stable (FNV-1a, deux graines de 32 bits) : 16 caractères hexadécimaux, sans dépendance Node. */
export function stableHash(input: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x85ebca6b);
    b ^= b >>> 13;
  }
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, "0");
  return hex(a) + hex(b);
}

/** « 4 h », « 2 h 45 », « 45 min » */
export function formatDurationFr(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}

/** Montant en francs entiers, avec espace fine insécable pour les milliers (« 1 234 »). */
export function formatChf(cents: number): string {
  return String(Math.round(Math.abs(cents) / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((x, y) => x - y);
  const mid = s.length >> 1;
  return s.length % 2 ? (s[mid] as number) : Math.round(((s[mid - 1] as number) + (s[mid] as number)) / 2);
}

const HHMM = /^(\d{1,2}):(\d{2})/;

function minutesOf(time: string | null | undefined): number | null {
  if (!time) return null;
  const m = HHMM.exec(time);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

const pad = (n: number) => String(n).padStart(2, "0");

function localIso(day: number, minutes: number): string {
  const d = day + Math.floor(minutes / 1440);
  const mm = ((minutes % 1440) + 1440) % 1440;
  return `${isoOfDay(d)}T${pad(Math.floor(mm / 60))}:${pad(mm % 60)}:00`;
}

/** Décalage UTC (minutes) d'un fuseau à un instant donné ; 0 si le fuseau est inconnu. */
export function tzOffsetMin(timeZone: string, utcMs: number): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).formatToParts(new Date(utcMs));
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
    const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
    return Math.round((asUtc - Math.floor(utcMs / 60_000) * 60_000) / 60_000);
  } catch {
    return 0;
  }
}

/**
 * Heures locales de départ et d'arrivée d'un vol (ISO sans décalage, heure de l'aéroport).
 * Heure de départ inconnue → 00:00. Arrivée : heure fournie, sinon départ + durée convertie
 * dans le fuseau d'arrivée, sinon identique au départ.
 */
export function flightTimes(input: {
  day: number;
  departTime?: string | null;
  arriveTime?: string | null;
  arriveDayOffset?: number | null;
  durationMin?: number | null;
  fromTz?: string;
  toTz?: string;
}): { depart: string; arrive: string } {
  const dep = minutesOf(input.departTime);
  const depart = localIso(input.day, dep ?? 0);
  const arr = minutesOf(input.arriveTime);
  if (arr !== null) {
    return { depart, arrive: localIso(input.day + (input.arriveDayOffset ?? 0), arr) };
  }
  if (dep !== null && input.durationMin && input.fromTz && input.toTz) {
    const naiveUtc = input.day * 86_400_000 + dep * 60_000;
    const departUtc = naiveUtc - tzOffsetMin(input.fromTz, naiveUtc) * 60_000;
    const arriveUtc = departUtc + input.durationMin * 60_000;
    const local = arriveUtc + tzOffsetMin(input.toTz, arriveUtc) * 60_000;
    return { depart, arrive: localIso(Math.floor(local / 86_400_000), Math.floor((local % 86_400_000) / 60_000)) };
  }
  return { depart, arrive: depart };
}

import { XMLParser } from "fast-xml-parser";
import type { Pool } from "@anywhen/db";
import type { Logger } from "../logger";

export const ECB_DAILY_URL = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml";

export interface EcbRates {
  date: string; // YYYY-MM-DD
  /** 1 EUR = rate unités de la devise */
  perEur: Record<string, number>;
}

/** Lit le fichier quotidien de la BCE. Fonction pure. */
export function parseEcbRates(xml: string): EcbRates {
  const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "", removeNSPrefix: true, parseAttributeValue: false });
  const doc = parser.parse(xml) as { Envelope?: { Cube?: { Cube?: { time?: string; Cube?: unknown } } } };
  const day = doc.Envelope?.Cube?.Cube;
  const date = day?.time;
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("BCE : date absente ou invalide");
  const list = Array.isArray(day.Cube) ? day.Cube : day.Cube ? [day.Cube] : [];
  const perEur: Record<string, number> = {};
  for (const item of list as { currency?: string; rate?: string }[]) {
    const rate = Number(item.rate);
    if (item.currency && /^[A-Z]{3}$/.test(item.currency) && Number.isFinite(rate) && rate > 0) perEur[item.currency] = rate;
  }
  if (Object.keys(perEur).length === 0) throw new Error("BCE : aucun taux trouvé");
  return { date, perEur };
}

/**
 * Convertit des taux « par euro » en `rate_to_chf` : 1 unité de devise = X CHF.
 * La BCE cote tout contre l'euro, on passe donc par le taux EUR/CHF. Fonction pure.
 */
export function toChfRates(rates: EcbRates): { date: string; currency: string; rateToChf: number }[] {
  const chfPerEur = rates.perEur.CHF;
  if (!chfPerEur) throw new Error("BCE : taux CHF absent, conversion impossible");
  const round = (n: number) => Math.round(n * 1e8) / 1e8;
  const out = [
    { date: rates.date, currency: "CHF", rateToChf: 1 },
    { date: rates.date, currency: "EUR", rateToChf: round(chfPerEur) },
  ];
  for (const [currency, perEur] of Object.entries(rates.perEur)) {
    if (currency === "CHF") continue;
    out.push({ date: rates.date, currency, rateToChf: round(chfPerEur / perEur) });
  }
  return out.sort((a, b) => a.currency.localeCompare(b.currency));
}

export interface FxDeps {
  pool: Pool;
  log: Logger;
  fetchImpl?: typeof fetch;
}

/** Job `fx-rates` (SPEC.md §8) : taux BCE du jour → fx_rates. Idempotent (upsert). */
export async function runFxRates({ pool, log, fetchImpl = fetch }: FxDeps): Promise<{ date: string; count: number }> {
  const res = await fetchImpl(ECB_DAILY_URL, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`BCE : HTTP ${res.status}`);
  const rows = toChfRates(parseEcbRates(await res.text()));
  await pool.query(
    `insert into fx_rates (date, currency, rate_to_chf)
     select date, currency, rate_to_chf
     from jsonb_to_recordset($1::jsonb) as r(date date, currency char(3), rate_to_chf numeric)
     on conflict (date, currency) do update set rate_to_chf = excluded.rate_to_chf`,
    [JSON.stringify(rows.map((r) => ({ date: r.date, currency: r.currency, rate_to_chf: r.rateToChf })))],
  );
  const date = rows[0]!.date;
  log.info({ job: "fx-rates", date, count: rows.length }, "taux de change enregistrés");
  return { date, count: rows.length };
}

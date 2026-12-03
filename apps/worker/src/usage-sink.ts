import type { Pool } from "@anywhen/db";
import type { UsageSink } from "@anywhen/providers";

/** Comptabilité du budget API dans la table provider_usage (SPEC.md §7.2). */
export class PgUsageSink implements UsageSink {
  constructor(private readonly pool: Pool) {}

  async record(entry: { day: string; provider: string; calls: number; costMicroChf: number }): Promise<void> {
    await this.pool.query(
      `insert into provider_usage (day, provider, calls, cost_micro_chf) values ($1, $2, $3, $4)
       on conflict (day, provider) do update
       set calls = provider_usage.calls + excluded.calls,
           cost_micro_chf = provider_usage.cost_micro_chf + excluded.cost_micro_chf`,
      [entry.day, entry.provider, entry.calls, entry.costMicroChf],
    );
  }

  async spentMicroChf(day: string): Promise<number> {
    const res = await this.pool.query<{ total: string }>(
      "select coalesce(sum(cost_micro_chf), 0)::text as total from provider_usage where day = $1",
      [day],
    );
    return Number(res.rows[0]?.total ?? 0);
  }
}

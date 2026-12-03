import { GROUND } from "@anywhen/config";
import type { GroundMode } from "@anywhen/contracts";

const EARTH_RADIUS_KM = 6371;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Distance orthodromique en km. */
export function haversineKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

const RATE: Record<GroundMode, number> = {
  train: GROUND.trainCentsPerKm,
  bus: GROUND.busCentsPerKm,
  shuttle: GROUND.shuttleCentsPerKm,
  car: GROUND.carCentsPerKm,
};

/**
 * SPEC.md §20.3 : prix d'un trajet sol. Si le prix connu est null, estimation au km
 * (0,25 CHF/km en train, 0,70 CHF/km en voiture + parking), à signaler « estimation » dans l'interface.
 */
export function groundPrice(
  link: { mode: GroundMode; priceCents: number | null },
  distanceKm: number,
): { priceCents: number; estimated: boolean } {
  if (link.priceCents !== null) return { priceCents: link.priceCents, estimated: false };
  const parking = link.mode === "car" ? GROUND.carParkingCents : 0;
  return { priceCents: Math.round(Math.max(0, distanceKm) * RATE[link.mode]) + parking, estimated: true };
}

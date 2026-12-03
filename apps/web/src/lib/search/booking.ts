import type { FlightLeg, Itinerary, Ticket } from "@anywhen/contracts";
import { buildAviasalesSearchUrl } from "@anywhen/providers/links";

export interface TicketTrip {
  origin: string;
  destination: string;
  departDate: string;
  returnDate?: string;
  cabin: FlightLeg["cabin"];
  roundTrip: boolean;
}

const sameLeg = (a: FlightLeg, b: FlightLeg) => a.from === b.from && a.to === b.to && a.depart === b.depart;

/** Ce que couvre un billet : aller simple, ou aller-retour quand il contient des vols des deux sens. */
export function ticketTrip(it: Itinerary, ticket: Ticket): TicketTrip | null {
  const legs = ticket.legIndexes.map((i) => it.legs[i]).filter((l): l is FlightLeg => l?.kind === "flight");
  const first = legs[0];
  const last = legs[legs.length - 1];
  if (!first || !last) return null;
  const inboundFlights = (it.directions.inbound ?? []).filter((l): l is FlightLeg => l.kind === "flight");
  const out = legs.filter((l) => !inboundFlights.some((i) => sameLeg(i, l)));
  const back = legs.filter((l) => inboundFlights.some((i) => sameLeg(i, l)));
  const lastOut = out[out.length - 1];
  const firstBack = back[0];
  if (lastOut && firstBack) {
    return {
      origin: first.from,
      destination: lastOut.to,
      departDate: first.depart.slice(0, 10),
      returnDate: firstBack.depart.slice(0, 10),
      cabin: first.cabin,
      roundTrip: true,
    };
  }
  return { origin: first.from, destination: last.to, departDate: first.depart.slice(0, 10), cabin: first.cabin, roundTrip: false };
}

/** Lien de réservation d'un billet (§13.3) : lien profond du fournisseur s'il existe, sinon recherche Aviasales. */
export function bookingUrl(it: Itinerary, ticket: Ticket, adults: number, marker?: string): string | null {
  if (ticket.deepLink?.startsWith("https://")) return ticket.deepLink;
  const trip = ticketTrip(it, ticket);
  if (!trip) return null;
  try {
    return buildAviasalesSearchUrl({
      origin: trip.origin,
      destination: trip.destination,
      departDate: trip.departDate,
      ...(trip.returnDate ? { returnDate: trip.returnDate } : {}),
      adults,
      cabin: trip.cabin,
      ...(marker ? { marker } : {}),
    });
  } catch {
    return null;
  }
}

/** Codes ville IATA des métropoles à plusieurs aéroports. Ailleurs, code ville = code aéroport. */
export const METRO: Record<string, string[]> = {
  LON: ["LHR", "LGW", "STN", "LTN", "LCY", "SEN"],
  PAR: ["CDG", "ORY", "BVA"],
  NYC: ["JFK", "EWR", "LGA"],
  TYO: ["NRT", "HND"],
  MIL: ["MXP", "LIN", "BGY"],
  ROM: ["FCO", "CIA"],
  BUE: ["EZE", "AEP"],
  RIO: ["GIG", "SDU"],
  SAO: ["GRU", "CGH", "VCP"],
  STO: ["ARN", "BMA", "NYO"],
  WAS: ["IAD", "DCA", "BWI"],
  CHI: ["ORD", "MDW"],
  YTO: ["YYZ", "YTZ"],
  YMQ: ["YUL"],
  SEL: ["ICN", "GMP"],
  OSA: ["KIX", "ITM"],
  BJS: ["PEK", "PKX"],
  SHA: ["PVG", "SHA"],
  JKT: ["CGK", "HLP"],
  DXB: ["DXB", "DWC"],
  IST: ["IST", "SAW"],
  BKK: ["BKK", "DMK"],
  KUL: ["KUL", "SZB"],
  OSL: ["OSL", "TRF"],
  REK: ["KEF", "RKV"],
  BUH: ["OTP"],
  TCI: ["TFS", "TFN"],
  ORL: ["MCO", "SFB"],
  HOU: ["IAH", "HOU"],
  DFW: ["DFW", "DAL"],
  MOW: ["SVO", "DME", "VKO"],
  // Aéroports récents qui ont repris le trafic d'un code ville plus ancien
  DKR: ["DSS"],
  PNH: ["KTI"],
  REP: ["SAI"],
};

export const CITY_OF_AIRPORT: Record<string, string> = Object.fromEntries(
  Object.entries(METRO).flatMap(([city, airports]) => airports.map((a) => [a, city])),
);

/** Régions du moteur (pré-élagage, niveau 3 de fare_history), par pays ISO. */
const REGIONS: Record<string, string> = {
  "europe-west": "AD AT BE CH DE FR GB GG IE IM JE LI LU MC NL",
  "europe-south": "AL BA CY ES GI GR HR IT ME MK MT PT RS SI SM TR VA XK",
  "europe-north": "AX DK EE FI FO GL IS LT LV NO SE SJ",
  "europe-east": "AM AZ BG BY CZ GE HU MD PL RO RU SK UA",
  "africa-north": "DZ EG EH LY MA SD TN",
  "africa-sub": "AO BF BI BJ BW CD CF CG CI CM CV DJ ER ET GA GH GM GN GQ GW KE KM LR LS MG ML MR MU MW MZ NA NE NG RE RW SC SH SL SN SO SS ST SZ TD TG TZ UG YT ZA ZM ZW",
  "middle-east": "AE BH IL IQ IR JO KW LB OM PS QA SA SY YE",
  "asia-central": "KG KZ TJ TM UZ",
  "asia-south": "AF BD BT IN LK MV NP PK",
  "asia-southeast": "BN ID KH LA MM MY PH SG TH TL VN",
  "asia-east": "CN HK JP KP KR MN MO TW",
  "america-north": "BM CA PM US",
  "america-central": "BZ CR GT HN MX NI PA SV",
  caribbean: "AG AI AW BB BL BQ BS CU CW DM DO GD GP HT JM KN KY LC MF MQ MS PR SX TC TT VC VG VI",
  "america-south": "AR BO BR CL CO EC FK GF GY PE PY SR UY VE",
  oceania: "AS AU CC CK CX FJ FM GU KI MH MP NC NF NR NU NZ PF PG PW SB TO TV VU WF WS",
};
export const REGION_OF_COUNTRY: Record<string, string> = Object.fromEntries(
  Object.entries(REGIONS).flatMap(([region, list]) => list.split(" ").map((c) => [c, region])),
);

/** Noms de ville affichés en français pour les aéroports du cluster (OurAirports donne la commune). */
export const CITY_NAME_OVERRIDE: Record<string, string> = {
  GVA: "Genève",
  LYS: "Lyon",
  BSL: "Bâle-Mulhouse",
  ZRH: "Zurich",
  MXP: "Milan",
  TRN: "Turin",
  BRN: "Berne",
};

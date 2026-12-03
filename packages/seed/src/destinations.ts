/**
 * Liste CURATÉE de destinations (Phase 0). Ce n'est PAS le « top 400 par volume Travelpayouts »
 * de SPEC.md §20.5 : elle sera complétée et reclassée en Phase 1 avec les volumes réels.
 *
 * Format : code ville IATA | pays | tags | coût de séjour CHF/jour | meilleurs mois
 * `daily_cost` est une ESTIMATION grossière (hébergement milieu de gamme + repas, par personne),
 * non sourcée : à remplacer par une source vérifiable avant de l'afficher comme un fait.
 */
const RAW = `
LIS PT city,sun,culture 110 4,5,6,9,10
OPO PT city,culture 100 5,6,7,8,9
FAO PT beach,sun 105 5,6,7,8,9,10
FNC PT nature,sun 100 4,5,6,7,8,9,10
PDL PT nature 95 6,7,8,9
MAD ES city,culture 120 4,5,6,9,10
BCN ES city,beach,culture 140 5,6,9,10
AGP ES beach,sun 115 4,5,6,9,10
SVQ ES city,culture,sun 110 3,4,5,10,11
VLC ES city,beach,sun 110 4,5,6,9,10
PMI ES beach,sun 135 5,6,7,8,9
IBZ ES beach,sun 160 5,6,9
TCI ES sun,beach,nature 105 1,2,3,4,10,11,12
LPA ES sun,beach 105 1,2,3,4,10,11,12
ACE ES sun,beach,nature 105 1,2,3,4,10,11,12
FUE ES sun,beach 100 1,2,3,4,10,11,12
LON GB city,culture 210 5,6,7,8,9
EDI GB city,culture,nature 170 5,6,7,8
DUB IE city,culture 180 5,6,7,8,9
PAR FR city,culture 190 4,5,6,9,10
NCE FR beach,sun,city 170 5,6,7,8,9
AJA FR beach,nature,sun 150 5,6,7,8,9
AMS NL city,culture 190 4,5,6,7,8,9
BRU BE city,culture 150 5,6,7,8,9
BER DE city,culture 140 5,6,7,8,9
MUC DE city,culture 160 5,6,7,9,12
HAM DE city 150 5,6,7,8
VIE AT city,culture 150 4,5,6,9,12
PRG CZ city,culture 105 4,5,6,9,12
BUD HU city,culture 95 4,5,6,9,10
WAW PL city,culture 95 5,6,7,8,9
KRK PL city,culture 85 5,6,7,8,9
CPH DK city,culture 200 5,6,7,8
STO SE city,culture 180 5,6,7,8
OSL NO city,nature 200 5,6,7,8
BGO NO nature 190 5,6,7,8
TOS NO nature,snow 200 1,2,3,6,7
HEL FI city 170 6,7,8
RVN FI snow,nature 190 12,1,2,3
REK IS nature,snow 230 6,7,8,2,3
ROM IT city,culture 150 4,5,6,9,10
VCE IT city,culture 170 4,5,6,9,10
NAP IT city,culture,sun 120 4,5,6,9,10
FLR IT city,culture 150 4,5,6,9,10
CTA IT sun,beach,culture 105 5,6,9,10
PMO IT sun,beach,culture 105 5,6,9,10
CAG IT beach,sun 120 5,6,7,9
OLB IT beach,sun 150 6,7,9
BRI IT sun,beach,culture 105 5,6,9,10
ATH GR city,culture,sun 110 4,5,6,9,10
SKG GR city,beach 95 5,6,9
HER GR beach,sun,culture 100 5,6,9,10
JTR GR beach,sun 180 5,6,9,10
JMK GR beach,sun 200 6,7,9
RHO GR beach,sun,culture 100 5,6,9,10
CFU GR beach,sun,nature 100 5,6,9
IST TR city,culture 85 4,5,6,9,10
AYT TR beach,sun 80 5,6,9,10
DLM TR beach,sun,nature 85 5,6,9,10
BJV TR beach,sun 95 5,6,9,10
ADB TR beach,sun,culture 80 5,6,9,10
LCA CY beach,sun 105 4,5,6,9,10,11
MLA MT sun,culture,beach,diving 115 4,5,6,9,10
DBV HR beach,sun,culture 140 5,6,9,10
SPU HR beach,sun 120 5,6,9
ZAG HR city 95 5,6,9,12
TIV ME beach,nature,sun 85 5,6,9
TIA AL beach,sun,nature 65 5,6,9
SOF BG city,snow 70 5,6,9,1,2
BUH RO city,culture 75 5,6,9
BEG RS city 70 5,6,9
TLL EE city,culture 105 5,6,7,8
RIX LV city,culture 90 5,6,7,8
VNO LT city,culture 85 5,6,7,8
TBS GE city,culture,nature 60 5,6,9,10
EVN AM culture,nature 60 5,6,9,10
RAK MA city,culture,sun 70 3,4,5,10,11
AGA MA beach,sun 70 3,4,5,10,11
CMN MA city 75 4,5,10
TUN TN culture,sun,beach 60 4,5,6,9,10
DJE TN beach,sun 60 4,5,6,9,10
CAI EG culture,city,sun 60 10,11,12,1,2,3
HRG EG beach,sun,diving 65 10,11,12,1,2,3,4
SSH EG beach,sun,diving 65 10,11,12,1,2,3,4
DXB AE city,sun,beach 180 11,12,1,2,3
AUH AE city,sun,beach 160 11,12,1,2,3
DOH QA city,sun 160 11,12,1,2,3
MCT OM nature,sun,culture 110 11,12,1,2,3
AMM JO culture,nature,sun 95 3,4,5,10,11
TLV IL city,beach,sun,culture 200 4,5,10,11
NBO KE nature 100 1,2,7,8,9
ZNZ TZ beach,sun,diving 95 6,7,8,9,1,2
CPT ZA city,nature,sun,beach 95 11,12,1,2,3
JNB ZA city,nature 85 5,6,7,8,9
MRU MU beach,sun,diving 130 5,6,9,10,11
SEZ SC beach,sun,diving,nature 200 4,5,10,11
DKR SN sun,beach,culture 80 11,12,1,2,3,4
SID CV beach,sun 95 11,12,1,2,3,4,5
BKK TH city,culture,sun 70 11,12,1,2
HKT TH beach,sun,diving 85 11,12,1,2,3
CNX TH culture,nature 55 11,12,1,2
USM TH beach,sun 95 1,2,3,4,7,8
KBV TH beach,sun,nature 70 11,12,1,2,3
SIN SG city,culture 190 2,3,4,7,8
KUL MY city,culture 65 5,6,7,12,1,2
LGK MY beach,sun,nature 75 12,1,2,3
DPS ID beach,sun,nature,culture,diving 70 5,6,7,8,9
JKT ID city 65 6,7,8,9
HAN VN city,culture 50 10,11,3,4
SGN VN city,culture 55 12,1,2,3
DAD VN beach,culture,sun 55 2,3,4,5
REP KH culture 50 11,12,1,2
PNH KH city,culture 50 11,12,1,2
MNL PH city 65 12,1,2,3,4
CEB PH beach,sun,diving 60 12,1,2,3,4
TYO JP city,culture 170 3,4,5,10,11
OSA JP city,culture 150 3,4,5,10,11
SEL KR city,culture 130 4,5,9,10
HKG HK city,culture 180 10,11,12,3,4
TPE TW city,culture,nature 110 10,11,3,4
BJS CN city,culture 110 4,5,9,10
SHA CN city 120 4,5,9,10
DEL IN city,culture 60 10,11,12,1,2,3
BOM IN city,culture 65 11,12,1,2
GOI IN beach,sun 55 11,12,1,2,3
COK IN nature,culture,beach 50 11,12,1,2
CMB LK beach,nature,culture,sun 60 12,1,2,3,7,8
MLE MV beach,sun,diving 280 11,12,1,2,3,4
KTM NP nature,culture 45 10,11,3,4
NYC US city,culture 290 4,5,6,9,10,12
BOS US city,culture 250 5,6,9,10
WAS US city,culture 230 4,5,9,10
MIA US beach,sun,city 250 11,12,1,2,3,4
ORL US sun 200 2,3,4,10,11
CHI US city,culture 220 5,6,9
LAX US city,beach,sun 250 4,5,6,9,10
SFO US city,nature 270 5,6,9,10
LAS US city,sun 190 3,4,5,10,11
SEA US city,nature 230 6,7,8,9
HNL US beach,sun,nature 300 4,5,9,10
YTO CA city 190 5,6,7,8,9
YMQ CA city,culture 170 6,7,8,9
YVR CA city,nature,snow 200 6,7,8,9,1,2
MEX MX city,culture 85 3,4,5,10,11
CUN MX beach,sun,diving 130 12,1,2,3,4
HAV CU culture,sun,beach 85 12,1,2,3,4
PUJ DO beach,sun 140 12,1,2,3,4
SJO CR nature,beach 110 12,1,2,3,4
PTY PA city,nature 105 1,2,3,4
BOG CO city,culture 65 12,1,2,7,8
CTG CO beach,sun,culture 85 12,1,2,3
LIM PE city,culture 75 12,1,2,3
CUZ PE culture,nature 70 5,6,7,8,9
SCL CL city,nature 95 10,11,12,1,2,3
BUE AR city,culture 80 3,4,5,10,11
RIO BR beach,sun,city 100 5,6,7,8,9
SAO BR city 95 4,5,8,9
PTP GP beach,sun,nature 140 12,1,2,3,4
FDF MQ beach,sun,nature 140 12,1,2,3,4
SYD AU city,beach,sun 210 10,11,12,2,3
MEL AU city,culture 190 11,12,2,3
AKL NZ city,nature 180 12,1,2,3
PPT PF beach,sun,diving,nature 280 5,6,7,8,9,10
`;

export const TAGS = ["sun", "city", "nature", "beach", "snow", "culture", "diving"] as const;

export interface DestinationSeed {
  city_code: string;
  country: string;
  tags: string[];
  daily_cost_cents: number;
  best_months: number[];
}

export const DESTINATIONS: DestinationSeed[] = RAW.trim()
  .split("\n")
  .map((line) => {
    const [city_code, country, tags, cost, months] = line.trim().split(/\s+/);
    if (!city_code || !country || !tags || !cost || !months) throw new Error(`Ligne destination invalide : ${line}`);
    return {
      city_code,
      country,
      tags: tags.split(","),
      daily_cost_cents: Number(cost) * 100,
      best_months: months.split(",").map(Number),
    };
  });

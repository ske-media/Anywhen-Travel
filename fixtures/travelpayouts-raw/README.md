# fixtures/travelpayouts-raw

Réponses de l'API de données Travelpayouts / Aviasales **écrites à la main** d'après la documentation
(décembre 2026). Ce ne sont **pas** des réponses enregistrées : aucun appel réel n'a été fait, et les prix
sont fictifs. Elles servent aux tests de l'adaptateur (`packages/providers/src/travelpayouts.test.ts`).

| Fichier | Endpoint | Forme |
|---|---|---|
| `prices_for_dates.GVA-BKK.rt.json` | `/aviasales/v3/prices_for_dates` | confirmée par la doc officielle |
| `prices_for_dates.GVA-LON.ow.json` | `/aviasales/v3/prices_for_dates` (aller simple) | confirmée |
| `grouped_prices.GVA-BKK.json` | `/aviasales/v3/grouped_prices` | NON vérifiée (objet indexé par date, supposé) |
| `get_latest_prices.GVA-BKK.business.json` | `/aviasales/v3/get_latest_prices` | NON vérifiée (forme de `/v2/prices/latest`) |
| `error.json` | réponse d'erreur | NON vérifiée |

À remplacer par de vraies réponses enregistrées dès qu'un jeton est disponible.

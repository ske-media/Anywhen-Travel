# Anywhen — Design system

> Direction : **« Mousse & Néon »**. Une app de voyage premium, nocturne par défaut, avec du verre dépoli posé sur des photos de nature, un seul accent citron vert néon, et des cartes d'embarquement colorées pour les résultats.
> Les 5 images de `design/references/` sont la référence visuelle. En cas de doute, ce sont elles qui tranchent.

---

## 1. Ce qu'on prend de chaque référence

| Fichier | Ce qu'on reprend | Où dans Anywhen |
|---|---|---|
| `01-glass-moss-explore.webp` | Panneaux en verre dépoli clair sur photo plein cadre, puces de catégorie avec icône ronde, grille de tuiles « Features » (icône + titre + sous-titre), barre de progression citron, nav du bas en pilule avec l'onglet actif noir + rond citron, gros titres en graisse légère | Accueil, page détail d'un voyage, tuiles d'infos (Deal Score, durée, escales, confort), nav mobile |
| `02-planning-charts.webp` | Frise verticale de planning avec vignettes photo, sélecteur de jours en pastilles (jour actif = rond citron), graphique en lignes citron avec bulle de valeur, jauges en arc, carte graphique en verre sombre sur photo | Frise du voyage (vols, escales, trajets sol), calendrier, historique de prix, jauges Deal Score / confort |
| `03-dark-auth.webp` | Fond quasi noir avec halo olive radial et trame de points, orbe / globe vert au centre, champs sombres à bord fin, gros bouton citron-jaune pleine largeur, boutons Google / Apple en contour | Connexion, inscription, onboarding, modales sombres |
| `04-boarding-pass-seats.webp` | Cartes d'embarquement empilées (rose, violet, citron) avec codes IATA géants, pastille noire de durée au centre, encoches latérales, fond noir avec grille fine et dégradé citron, sélecteur de cabine « Business ⌄ » | **Cartes résultat** (le cœur de l'app), comparateur de cabines, alertes |
| `05-hero-website.webp` | Photo aérienne plein écran, barre de navigation en verre arrondie, titre géant blanc sur 3 lignes, paragraphe à droite, bouton blanc « Book Now » en pilule, bouton flèche vers le bas en verre | Landing page marketing (desktop) |

---

## 2. Tokens

Implémentés en variables CSS dans `apps/web/src/styles/tokens.css` et exposés à Tailwind (`theme.extend`).

### 2.1 Couleurs

```css
:root {
  /* Fonds (mode nuit = défaut) */
  --bg:            #0A0C08;  /* fond principal, quasi noir légèrement vert */
  --bg-elevated:   #12150F;  /* cartes sombres, champs */
  --bg-sunken:     #050604;
  --glow-olive:    #2C3A10;  /* halo radial derrière les orbes (réf. 03) */
  --moss-900:      #1E2A14;
  --moss-700:      #3E5A24;
  --moss-500:      #5F8A34;  /* vert mousse des photos */

  /* Accent unique */
  --lime-400:      #C8F560;  /* accent principal : CTA, actif, lignes de graphe (réf. 01, 02) */
  --lime-300:      #E4F95A;  /* variante citron-jaune des gros boutons (réf. 03) */
  --lime-glow:     rgba(200, 245, 96, 0.35);

  /* Cartes d'embarquement (réf. 04) : uniquement pour les cartes résultat */
  --pass-lime:     #DDF26B;
  --pass-violet:   #5B5BE6;
  --pass-pink:     #F25CA8;
  --pass-sky:      #7CC8F2;
  --pass-sand:     #F2D39B;

  /* Texte */
  --text:          #F4F6EF;
  --text-muted:    #A3A89A;
  --text-faint:    #6B7063;
  --text-on-lime:  #0A0C08;

  /* Verre */
  --glass-dark:    rgba(18, 21, 15, 0.55);
  --glass-light:   rgba(240, 243, 236, 0.62);  /* panneaux clairs (réf. 01) */
  --glass-border:  rgba(255, 255, 255, 0.14);
  --glass-blur:    24px;

  /* Sémantique */
  --good:          #8BE36B;
  --warning:       #F2B84B;
  --danger:        #F26B5B;   /* badge « billets séparés » à risque */
  --info:          #7CC8F2;

  /* Lignes */
  --line:          rgba(255, 255, 255, 0.08);
  --grid:          rgba(200, 245, 96, 0.06);   /* grille de fond (réf. 04) */
}

[data-theme="light"] {
  --bg:            #F3F5F0;
  --bg-elevated:   #FFFFFF;
  --text:          #0E110B;
  --text-muted:    #5E6457;
  --text-faint:    #9AA092;
  --line:          rgba(0, 0, 0, 0.08);
  --glass-dark:    rgba(255, 255, 255, 0.6);
}
```

Règle d'or : **un seul accent (citron) par écran pour l'action**. Les couleurs de cartes d'embarquement servent à distinguer les résultats, jamais pour un bouton.

### 2.2 Typographie

- **Display / titres** : `Satoshi` (Fontshare, gratuite) en 300 à 500. Les grands titres sont **légers** (300-400), pas gras (réf. 01, 05).
- **UI / texte** : `Inter` 400/500/600.
- **Codes IATA et prix** : `Satoshi` 500, chiffres tabulaires (`font-variant-numeric: tabular-nums`).
- Repli : `Inter Tight`, puis `system-ui`.

| Token | Taille / interligne | Usage |
|---|---|---|
| `display-xl` | 72 / 76, -2 % | Titre hero landing (réf. 05) |
| `display-l` | 48 / 52, -1.5 % | Titre écran, prix vedette |
| `display-m` | 34 / 40 | Titre de section, nom de destination |
| `iata` | 44 / 44, 500 | Codes IATA sur les cartes (réf. 04) |
| `title` | 20 / 26, 500 | Titre de carte |
| `body` | 15 / 22 | Texte courant |
| `caption` | 13 / 18 | Sous-titres de tuiles, métadonnées |
| `micro` | 11 / 14, +2 %, uppercase | Étiquettes (FROM / TO, TERMINAL) |

### 2.3 Rayons, espacements, ombres

- Rayons : `sm 10px` (puces), `md 16px` (champs), `lg 24px` (tuiles), `xl 32px` (cartes, panneaux), `pill 999px` (boutons, nav).
- Espacement : grille de 4 px ; marges d'écran mobile 20 px, desktop 32 à 64 px.
- Ombres : quasi aucune. La profondeur vient du **flou de verre** et du **halo citron** (`box-shadow: 0 0 40px var(--lime-glow)`) sur l'élément actif uniquement.

### 2.4 Fonds

- **Photo plein cadre** (mousse, montagne, mer vue du ciel) + voile `linear-gradient(to bottom, transparent, var(--bg) 85%)`.
- **Nuit** : `var(--bg)` + halo radial `radial-gradient(circle at 50% 20%, var(--glow-olive), transparent 60%)` + trame de points 1 px tous les 12 px à 6 % d'opacité (réf. 03).
- **Grille** : quadrillage 32 px `var(--grid)` + dégradé citron en bas d'écran (réf. 04), pour les écrans résultats.

### 2.5 Mouvement

- Durées : 150 ms (survol), 240 ms (ouverture), 420 ms (transitions d'écran). Courbe `cubic-bezier(0.2, 0.8, 0.2, 1)`.
- Cartes résultat : entrée en cascade (décalage 40 ms), légère rotation de -1° à 0° comme des billets posés.
- Passage « vérifié » d'une carte : flash citron 600 ms sur le Deal Score + coche.
- Globe : rotation lente automatique, s'arrête au survol.
- Respect de `prefers-reduced-motion` : aucune animation hors fondu.

---

## 3. Composants

| Composant | Description | Réf. |
|---|---|---|
| `GlassPanel` | Panneau `backdrop-filter: blur(var(--glass-blur))`, bord 1 px `--glass-border`, rayon `xl`. Variantes `dark` / `light` | 01, 02 |
| `PillButton` | Primaire : fond `--lime-400`, texte `--text-on-lime`, hauteur 56 px, icône à gauche. Secondaire : contour 1 px. Blanc : fond blanc, texte noir (réf. 05) | 03, 05 |
| `CategoryChip` | Pilule verre avec pastille d'icône ronde à gauche ; actif = fond blanc | 01 |
| `FeatureTile` | Tuile carrée rayon `lg`, icône dans un petit rond, titre `body/500`, sous-titre `caption/muted`. Tuile active légèrement inclinée et teintée bleu ciel (réf. 01 « Trails ») | 01 |
| `BottomNav` | Pilule flottante ; onglet actif = pilule noire + rond citron avec icône + libellé | 01 |
| `BoardingPassCard` | **Carte résultat**. Fond couleur `--pass-*`, codes IATA géants à gauche et à droite, ville en dessous avec icône de lieu, pastille noire centrale « ✈ 2 h 10 », date, encoches demi-cercle sur les côtés, ligne pointillée, talon avec infos (Deal Score, escales, cabine). Empilables avec effet de pile | 04 |
| `DealScoreGauge` | Jauge en arc 0-100, trait citron, valeur au centre en `display-m` | 02 |
| `PriceChart` | Graphe en lignes, aire hachurée citron sous la courbe, bulle de valeur au point courant (« Sept. 48 km +2,6 % » → « Janv. 412 CHF -18 % ») | 02 |
| `DayPicker` | Pastilles jour (nombre + jour court), actif = rond citron | 02 |
| `TripTimeline` | Frise verticale : point + trait, vignette photo, heure, titre, menu « … ». Types : vol, trajet sol, escale (bloc plus haut avec photo de la ville) | 02 |
| `CabinSwitch` | Segmenté Éco / Premium / Business, ou menu « Business ⌄ » | 04 |
| `AuthCard` | Écran sombre centré, orbe-globe en haut, champs sombres, gros bouton citron-jaune, séparateur « Ou continuer avec », boutons Google / Apple | 03 |
| `Badge` | Petite pilule : `good` (Business accessible, Vérifié), `warning` (Prix du cache, vu il y a 6 h), `danger` (Billets séparés), `info` (Escale offerte) | — |
| `GlobeExplorer` | Globe 3D sombre, points lumineux citron (taille = Deal Score), arcs depuis l'origine vers les destinations | 03 (orbe) |
| `ProgressBar` | Barre fine, remplissage citron, graduations aux extrémités | 01 |

---

## 4. Écrans (mobile d'abord, puis desktop)

1. **Landing (desktop)** — style réf. 05 : photo aérienne plein écran, nav en verre (Logo · Comment ça marche · Business · Tarifs · Connexion · bouton blanc « Trouver mon vol »), titre géant « Le monde entier, au prix le plus fou. », paragraphe à droite, barre de recherche en verre en dessous, bouton flèche. Ensuite : 3 exemples réels de trouvailles en cartes d'embarquement, section « Comment on trouve ces prix » (les leviers), section Business, tarifs, FAQ, pied de page.
2. **Recherche (accueil app)** — style réf. 01 : titre léger « Où veux-tu aller ? », champ en verre avec bouton filtre citron, puces de mode (Je sais où · Surprends-moi · Voyage-escale), puces d'envies (Soleil, Ville, Nature, Plage, Neige), carte « Trouvailles du jour » en pile de cartes d'embarquement.
3. **Surprends-moi** — globe plein écran sur fond nuit, curseur de budget en bas, liste glissante de destinations en cartes d'embarquement.
4. **Résultats** — fond grille (réf. 04), en-tête résumé des contraintes en puces, tri (Deal Score · Prix · Durée · Confort), liste de `BoardingPassCard` qui passent de « cache » à « vérifié » en direct.
5. **Détail d'un voyage** — style réf. 01 (écran de droite) : photo de destination en haut, titre, prix vedette, `CabinSwitch`, tuiles (Deal Score, Durée totale, Escales, Confort, Bagages, Risque), « Pourquoi c'est moins cher » (liste des leviers avec économie), `TripTimeline`, `PriceChart` de l'historique, bouton citron « Réserver chez [partenaire] ».
6. **Calendrier** — grille thermique aller × retour, `DayPicker` pour les dates.
7. **Alertes** — liste de cartes, création en langage naturel.
8. **Auth / onboarding** — style réf. 03 : connexion, inscription, mot de passe oublié, puis onboarding en 3 étapes (aéroports acceptés, bagages, nationalité et programmes de fidélité).
9. **Profil & abonnement** — tuiles, jauges, plan actuel, bouton de mise à niveau.

---

## 5. Accessibilité

- Contraste AA minimum : le texte sur verre clair passe en `--text` (pas `--text-muted`) dès que la photo dessous est claire. Vérifier chaque écran.
- Texte sur cartes d'embarquement : noir sur `--pass-lime`, `--pass-sky`, `--pass-sand` ; blanc sur `--pass-violet` et `--pass-pink`.
- Focus visible : anneau 2 px citron + 2 px de décalage.
- Le globe a une alternative en liste accessible.
- Tailles de cible : 44 × 44 px minimum.

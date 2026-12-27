# Observatoire des données du Maroc

**Application en ligne :** https://observatoire-donnees-maroc.vercel.app

Un site web en français, interactif et vérifiable, qui présente des **statistiques publiques réelles** sur le Maroc et ses **12 régions** : population, emploi, éducation, santé, climat, eau, agriculture & pêche, tourisme et économie.

> **Règle éditoriale absolue** : aucune statistique n'est inventée, estimée, interpolée ou complétée. Chaque valeur affiche son **unité**, son **année**, sa **source exacte** et un **lien vers la source officielle**. Lorsqu'une donnée régionale n'existe pas, l'interface affiche clairement **« Donnée non disponible »** sans jamais substituer une valeur nationale.

**En chiffres :** 924 observations · 58 indicateurs · 12 régions · 9 thèmes · 6 sources officielles — chaque valeur sourcée, datée et vérifiable.

**Lancer l'application en local :**

```bash
npm install
npm run dev
```

Puis ouvrir <http://127.0.0.1:5173/> (détail des commandes : [Installation et lancement](#installation-et-lancement)).

---

## Fonctionnalités

| Vue | Ce que l'on peut faire |
| --- | --- |
| **Accueil** | Identité visuelle marocaine sobre (bleu atlantique, sable, or, motif géométrique discret), 4 chiffres clés nationaux sourcés, accès direct aux vues et aux fiches |
| **Carte des régions** | Carte SVG interactive des 12 régions (limites officielles RGPH 2024), filtres par thème / indicateur / année, sélection à la souris **ou au clavier** (Tab + Entrée), panneau régional listant tous les indicateurs disponibles avec sources |
| **Tableau de bord** | Filtres par périmètre (régional / national), thème, indicateur, année et territoire ; classement en barres, courbe d'évolution, tableau détaillé avec statuts et liens de sources |
| **Comparaison** | Comparaison de deux régions sur un indicateur et une année, écart absolu et relatif calculés uniquement si les deux valeurs existent, matrice complète des indicateurs des deux régions |
| **Indicateurs** | Recherche textuelle + filtres thème/périmètre sur 58 indicateurs documentés ; fiche détaillée avec définition, valeur, évolution, unité, année, référence exacte, source, statut et limites d'interprétation |
| **Sources et méthode** | Catalogue des 6 sources, empreintes SHA-256, méthode reproductible de collecte/nettoyage/mise à jour, et explicitations de ce que les données **ne permettent pas** de conclure |

**Accessibilité & performance** : interface entièrement en français, contrastes vérifiés, navigation clavier, lien d'évitement, `aria-live` sur les résultats, états de chargement / erreur / donnée manquante, `prefers-reduced-motion`, responsive mobile (390 px) et ordinateur (1440 px), données embarquées en JSON sans appel API au chargement.

---

## Aperçu visuel

Trois captures réelles sont versionnées ci-dessous. La vérification navigateur génère localement l'ensemble des captures de chaque vue (Accueil ordinateur et téléphone, Carte des 12 régions, Tableau de bord, Comparaison, Fiche d'indicateur) dans `docs/captures/` :

| Vue | Capture |
| --- | --- |
| Accueil (ordinateur) | ![Accueil](docs/captures/accueil-desktop.png) |
| Carte des 12 régions | ![Carte](docs/captures/carte-desktop.png) |
| Tableau de bord | ![Tableau de bord](docs/captures/tableau-de-bord-desktop.png) |

```bash
npm run dev          # dans un premier terminal
npm run check:e2e    # génère les captures et vérifie l'interface dans un vrai navigateur
```

---

## Sources de données réellement utilisées

Toutes les données proviennent de sources publiques officielles, avec URL et empreintes SHA-256 dans `data/raw/manifest.json`. **État actuel du dépôt :** les trois PDF HCP et le fichier Excel RGPH 2024 ne sont pas encore versionnés dans `data/raw/` (seuls le GeoJSON des régions et le cache Banque mondiale y figurent) ; ils restent téléchargeables depuis les liens officiels du tableau ci-dessous, et `scripts/verify_data.py` signale leur absence tant qu'ils n'ont pas été restaurés localement.

| Source | Contenu exploité | Périmètre |
| --- | --- | --- |
| **[HCP — Population légale RGPH 2024](https://www.hcp.ma/Population-legale-du-Royaume-du-Maroc-repartie-par-regions-provinces-et-prefectures-et-communes-selon-les-resultats-du_a3974.html)** ([fichier Excel](https://www.hcp.ma/file/242341/)) | Population légale, ménages, urbain/rural par région (décret n° 2.24.1009) | 12 régions + national |
| **[HCP — Comptes régionaux 2024](https://www.hcp.ma/file/248487/)** | PIB régional, PIB par habitant, croissance en volume, structure sectorielle, DCFM par habitant (2023 & 2024 semi-définitifs) | 12 régions + national |
| **[HCP — Le Maroc en chiffres 2025](https://hcp.ma/file/246113)** | Production d'eau potable (ONEE), nuitées et capacité en lits touristiques (Ministère du Tourisme), débarquements de pêche (Ministère de l'Agriculture et de la Pêche maritime) | 12 régions / 9 régions côtières + national |
| **[HCP — Les indicateurs sociaux du Maroc, édition 2026](https://hcp.ma/file/248623)** | Urbanisation, accroissement 2014-2024, fécondité, alphabétisation, activité/chômage (ENE), médecins (Ministère de la Santé), retard de croissance (ENPS 2018) | 12 régions (emploi : 9 régions) + national |
| **[HCP — Limites RGPH 2024](https://tilesbis.rgphapps.ma/data/n2024r.json)** ([GeoJSON redistribué](https://github.com/i-emek/Morocco-Geospatial-Visualisations)) | Contours des 12 régions pour la carte uniquement | Géographie |
| **[Banque mondiale — World Development Indicators (API v2 officielle)](https://api.worldbank.org/v2/country/MAR/indicator/)** | 20 séries nationales 2000–2026 (population, espérance de vie, chômage OIT, éducation, énergie/climat, eau, agriculture, tourisme) ; chaque fiche pointe vers l'URL exacte de l'indicateur | National uniquement |

**Jeu de données produit** : 924 observations, 58 indicateurs, 12 régions, 9 thèmes, 6 sources.

---

## Architecture

```
observatoire-donnees-maroc/
├── data/
│   ├── raw/                       # Sources officielles conservées + manifest.json (SHA-256) + cache WDI
│   │   └── worldbank/             # Réponses API Banque mondiale mises en cache
│   └── processed/                 # JSON structurés : regions, themes, sources, indicators, observations, meta
├── scripts/
│   ├── collect_data.py            # Collecte + extraction PDF/Excel + contrôles de sommes → JSON
│   ├── verify_data.py             # Contrôles d'intégrité des données et des liens de sources
│   ├── e2e_check.mjs              # Vérification navigateur réelle (Chrome/Chromium) + captures
│   └── requirements.txt
├── src/
│   ├── components/                # Carte SVG (d3-geo), graphiques (Recharts), en-tête, badges
│   ├── lib/data.ts                # Sélecteurs, filtres, recherche, formatage, comparaison
│   ├── styles/global.css          # Identité visuelle, responsive, accessibilité
│   ├── types.ts
│   └── views/                     # Accueil, Carte, Tableau de bord, Comparaison, Indicateurs, Sources
├── public/
│   ├── regions-2024.geojson       # Limites officielles RGPH 2024
│   └── favicon.svg
├── tests/                         # Tests Vitest : intégrité données, sélecteurs, interface
├── docs/captures/                 # Captures d'écran réelles
└── README.md
```

Séparation stricte : **données** (`data/`) → **collecte et contrôle** (`scripts/`) → **logique de sélection** (`src/lib/`) → **interface** (`src/views/`, `src/components/`).

Stack : React 19 + TypeScript + Vite + Recharts + d3-geo + Vitest / Testing Library + Playwright Core (vérification navigateur). Aucune clé API, aucun secret, aucune collecte de données personnelles.

---

## Installation et lancement

Prérequis : **Node.js ≥ 20** et **Python ≥ 3.10** (uniquement pour régénérer les données).

```bash
cd "observatoire-donnees-maroc"
npm install
npm run dev
```

**Commande exacte de lancement** : `npm run dev` → <http://127.0.0.1:5173/>

Autres commandes :

```bash
npm run build          # Build de production dans dist/
npm run preview        # Prévisualisation du build sur http://127.0.0.1:4173/
npm test               # 15 tests automatisés (données, filtres, comparaison, interface)
npm run data:verify    # Contrôle d'intégrité Python (SHA-256, agrégats, URLs)
npm run check:e2e      # Vérification navigateur réelle (serveur local + Chrome/Chromium)
npm run check          # data:verify + test + build
```

Pour `npm run check:e2e`, définir `CHROME_PATH` si Chrome/Chromium n'est pas dans un emplacement standard, et `E2E_URL` si le serveur tourne sur une autre adresse.

---

## Méthode de mise à jour des données

1. Déposer les nouvelles versions des fichiers officiels dans `data/raw/` (mêmes noms de fichiers) et mettre à jour les URL/métadonnées dans `scripts/collect_data.py` si les liens changent.
2. Régénérer les fichiers structurés et le cache Banque mondiale :
   ```bash
   python -m pip install -r scripts/requirements.txt
   python scripts/collect_data.py --refresh
   ```
   OU, sans rafraîchir le cache WDI : `npm run data:collect`.
3. Mettre à jour `public/regions-2024.geojson` si le HCP publie un nouveau découpage.
4. Lancer tous les contrôles :
   ```bash
   npm run check
   npm run dev
   npm run check:e2e
   ```

Le collecteur échoue volontairement si une somme régionale ne correspond pas au total publié par la source, si une région attendue est absente ou si une observation est dupliquée.

---

## Limites connues et données manquantes

- **Emploi régional** : le HCP publie les taux d'activité et de chômage des trois régions du sud uniquement en regroupement « Régions du Sud ». Guelmim-Oued Noun, Laâyoune-Sakia El Hamra et Dakhla-Oued Ed-Dahab affichent donc « Donnée non disponible » pour ces indicateurs.
- **Climat régional** : aucune statistique climatique régionale publiée dans les sources retenues (pluviométrie HCP disponible par station uniquement, séries climatiques Banque mondiale nationales) → pas de carte climatique régionale.
- **Pêche côtière** : Fès-Meknès, Béni Mellal-Khénifra et Drâa-Tafilalet n'ont aucun débarquement publié ; la couverture exclut la pêche hauturière et l'aquaculture.
- **Données anciennes signalées** : retard de croissance des enfants de moins de 5 ans (ENPS **2018**, badge « Donnée ancienne ») ; production d'eau potable ONEE (**2023**) ; alphabétisation régionale lue sur la figure 8 du HCP (valeurs de graphique arrondies au dixième, sans tableau numérique publié).
- **Résultats 2024 semi-définitifs** : comptes régionaux, nuitées, capacité en lit et débarquements 2024 portent la mention « Semi-définitive (*) ». Les enclaves territoriales des comptes régionaux (1 471 millions de DH en 2024) ne sont pas rattachées aux 12 régions : la somme des PIB régionaux est donc inférieure au total national, à 1 million de DH d'arrondi près.
- **Périmètres non comparables** : les estimations modélisées de la Banque mondiale (chômage OIT, participation, scolarisation) ne sont pas comparables telles quelles aux enquêtes régionales du HCP (ENE) ; les nuitées touristiques ne couvrent que les établissements classés ; le ratio habitants/médecin est un indicateur calculé (population RGPH 2024 ÷ médecins 2024) et masque les disparités intra-régionales.

---

## Idées d'amélioration

- Intégrer les monographies régionales du HCP pour enrichir les indicateurs d'éducation et d'habitat au niveau régional.
- Ajouter un mode « téléchargement CSV » des vues filtrées avec citation automatique de la source.
- Automatiser la vérification périodique de la disponibilité des fichiers sources (CI hebdomadaire) et l'alerte en cas de nouvelle publication.
- Ajouter des graphiques de distribution (boîtes à moustaches) pour visualiser les écarts inter-régionaux.
- Publier un jeu de données ouvert au format CSV/Parquet enrichi des métadonnées de provenance.

---

---

## Questions fréquentes

**Pourquoi certaines cases affichent-elles « Donnée non disponible » ?**
Parce que la source officielle ne publie pas cette donnée à ce périmètre. L'observatoire n'invente, n'estime et n'interpole rien : il affiche le manque plutôt qu'un chiffre faux (voir [Limites connues](#limites-connues-et-données-manquantes)).

**Comment vérifier un chiffre affiché ?**
Chaque valeur porte son unité, son année, sa source exacte et un lien vers la source officielle ; les empreintes SHA-256 des fichiers originaux sont dans `data/raw/manifest.json` (voir l'état actuel du dépôt dans « Sources de données réellement utilisées »).

**Faut-il une clé API ou un compte ?**
Non. Les données sont embarquées en JSON, sans appel API au chargement, sans secret et sans collecte de données personnelles.

---

## Licences

Le **code** de ce projet est distribué sous licence [MIT](LICENSE). Les **données** restent la propriété de leurs producteurs respectifs (HCP, ministères marocains, Banque mondiale, ONEE) et sont utilisées ici comme données publiques avec attribution complète et lien vers chaque source. La redistribution des fichiers originaux conserve leurs mentions de provenance.

---

## Auteur et citation

> **Observatoire des données du Maroc** — conçu et développé par **El Houssaine Benadou**, avec l'assistance d'outils d'intelligence artificielle pour l'écriture du code, sous sa direction (choix des sources, règles de vérification et validation des résultats).
>
> Pour citer un chiffre : reprenez la source officielle indiquée sur sa fiche (HCP, ministères marocains, Banque mondiale, ONEE), avec son année — c'est elle qui fait foi.

- Courriel : [houssainebenadou@gmail.com](mailto:houssainebenadou@gmail.com)
- GitHub : [github.com/houssainebenadou-bit](https://github.com/houssainebenadou-bit)

© 2026 El Houssaine Benadou — code sous licence MIT (voir [Licences](#licences)) ; les données restent la propriété de leurs producteurs respectifs.

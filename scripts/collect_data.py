#!/usr/bin/env python3
"""Collecte reproductible des données de l'Observatoire des données du Maroc.

Sources exclusivement publiques et officielles :
  - Haut-Commissariat au Plan (HCP) : RGPH 2024, Comptes régionaux 2024,
    « Le Maroc en chiffres 2025 », « Les indicateurs sociaux du Maroc, édition 2026 »
  - Ministères marocains relayés par le HCP (Santé, Tourisme, Agriculture/Pêche, ONEE)
  - Banque mondiale : World Development Indicators via l'API officielle
  - Limites administratives RGPH 2024 (HCP, diffusion via i-emek/Morocco-Geospatial-Visualisations)

Règle absolue : aucune valeur manquante n'est estimée, interpolée ou complétée.
Une observation n'est écrite que si la valeur figure explicitement dans la source.

Usage :
    python scripts/collect_data.py            # utilise les fichiers raw + cache World Bank
    python scripts/collect_data.py --refresh  # rafraîchit les séries World Bank depuis l'API
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import time
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import urllib.request

import openpyxl
import pdfplumber

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
WB_CACHE = RAW / "worldbank"
PROCESSED = ROOT / "data" / "processed"

# --------------------------------------------------------------------------- #
# Catalogue des 12 régions (codes géographiques officiels du RGPH 2024)
# --------------------------------------------------------------------------- #

REGIONS = [
    {"id": "MA-01", "code": 1, "name": "Tanger-Tétouan-Al Hoceima", "shortName": "Tanger-Tétouan-Al Hoceima"},
    {"id": "MA-02", "code": 2, "name": "L'Oriental", "shortName": "Oriental"},
    {"id": "MA-03", "code": 3, "name": "Fès-Meknès", "shortName": "Fès-Meknès"},
    {"id": "MA-04", "code": 4, "name": "Rabat-Salé-Kénitra", "shortName": "Rabat-Salé-Kénitra"},
    {"id": "MA-05", "code": 5, "name": "Béni Mellal-Khénifra", "shortName": "Béni Mellal-Khénifra"},
    {"id": "MA-06", "code": 6, "name": "Casablanca-Settat", "shortName": "Casablanca-Settat"},
    {"id": "MA-07", "code": 7, "name": "Marrakech-Safi", "shortName": "Marrakech-Safi"},
    {"id": "MA-08", "code": 8, "name": "Drâa-Tafilalet", "shortName": "Drâa-Tafilalet"},
    {"id": "MA-09", "code": 9, "name": "Souss-Massa", "shortName": "Souss-Massa"},
    {"id": "MA-10", "code": 10, "name": "Guelmim-Oued Noun", "shortName": "Guelmim-Oued Noun"},
    {"id": "MA-11", "code": 11, "name": "Laâyoune-Sakia El Hamra", "shortName": "Laâyoune-Sakia El Hamra"},
    {"id": "MA-12", "code": 12, "name": "Dakhla-Oued Ed-Dahab", "shortName": "Dakhla-Oued Ed-Dahab"},
]
REGION_BY_ID = {r["id"]: r for r in REGIONS}

# Alias de noms tels qu'imprimés dans les tableaux PDF officiels
REGION_ALIASES: dict[str, str] = {
    "Tanger-Tétouan-Al Hoceima": "MA-01",
    "Tanger - Tétouan - Al Hoceima": "MA-01",
    "Tanger - Tétouan - Al Hoceïma": "MA-01",
    "Tanger-Tetouan-Al Hoceima": "MA-01",
    "Tanger-Tétouan-Al": "MA-01",
    "Oriental": "MA-02",
    "L’Oriental": "MA-02",
    "L'Oriental": "MA-02",
    "Fès-Meknès": "MA-03",
    "Fès - Meknès": "MA-03",
    "Rabat-Salé-Kénitra": "MA-04",
    "Rabat - Salé - Kénitra": "MA-04",
    "Béni Mellal-Khénifra": "MA-05",
    "Béni Mellal - Khénifra": "MA-05",
    "Casablanca-Settat": "MA-06",
    "Casablanca - Settat": "MA-06",
    "Casablanca- Settat": "MA-06",
    "Marrakech-Safi": "MA-07",
    "Marrakech - Safi": "MA-07",
    "Drâa-Tafilalet": "MA-08",
    "Drâa - Tafilalet": "MA-08",
    "Drâa- Tafilalet": "MA-08",
    "Souss-Massa": "MA-09",
    "Souss - Massa": "MA-09",
    "Sous - Massa": "MA-09",
    "Guelmim-Oued Noun": "MA-10",
    "Guelmim - Oued Noun": "MA-10",
    "Laâyoune-Sakia El Hamra": "MA-11",
    "Laayoune-Sakia El Hamra": "MA-11",
    "Laâyoune - Sakia El Hamra": "MA-11",
    "Laâyoune-Saguia al Hamra": "MA-11",
    "Laayoune-Sakia El": "MA-11",
    "Dakhla-Oued Ed-Dahab": "MA-12",
    "Dakhla-Oued Eddahab": "MA-12",
    "Dakhla - Oued Ed - Dahab": "MA-12",
    "Dakhla-Oued ed Dahab": "MA-12",
}

RAW_FILES = {
    "hcp_rgph2024_population_legale.xlsx": {
        "url": "https://www.hcp.ma/file/242341/",
        "publisher": "Haut-Commissariat au Plan",
        "description": "Population légale du Royaume du Maroc selon les résultats du RGPH 2024 (fichier Excel officiel)",
        "date": "2024-11-07",
    },
    "hcp_comptes_regionaux_2024.pdf": {
        "url": "https://www.hcp.ma/file/248487/",
        "publisher": "Haut-Commissariat au Plan",
        "description": "Comptes régionaux 2024 (données semi-définitives)",
        "date": "2025",
    },
    "hcp_maroc_en_chiffres_2025.pdf": {
        "url": "https://hcp.ma/file/246113",
        "publisher": "Haut-Commissariat au Plan",
        "description": "Le Maroc en chiffres 2025 (annuaire statistique, données 2022-2024)",
        "date": "2025",
    },
    "hcp_indicateurs_sociaux_2026.pdf": {
        "url": "https://hcp.ma/file/248623",
        "publisher": "Haut-Commissariat au Plan",
        "description": "Les indicateurs sociaux du Maroc, édition 2026 (données RGPH 2024, ENE, ENPS, Ministère de la Santé)",
        "date": "2026",
    },
    "hcp_rgph2024_regions.geojson": {
        "url": "https://raw.githubusercontent.com/i-emek/Morocco-Geospatial-Visualisations/main/data/rgph-2024/regions.geojson",
        "publisher": "Haut-Commissariat au Plan / i-emek (redistribution)",
        "description": "Limites des 12 régions issues des tuiles officielles du RGPH 2024 (tilesbis.rgphapps.ma/data/n2024r.json)",
        "date": "2024",
    },
}

SOURCES = [
    {
        "id": "src_hcp_rgph2024",
        "title": "HCP — Population légale selon les résultats du RGPH 2024",
        "organization": "Haut-Commissariat au Plan du Maroc",
        "url": "https://www.hcp.ma/Population-legale-du-Royaume-du-Maroc-repartie-par-regions-provinces-et-prefectures-et-communes-selon-les-resultats-du_a3974.html",
        "downloadUrl": "https://www.hcp.ma/file/242341/",
        "file": "hcp_rgph2024_population_legale.xlsx",
        "reference": "Décret n° 2.24.1009 ; fichier Excel « Population légale » ; lignes 8-46",
        "scope": "régional et national",
        "license": "Données publiques officielles du HCP",
        "note": "Recensement au 1er septembre 2024. Population légale : 36 828 330 habitants ; 9 275 038 ménages.",
    },
    {
        "id": "src_hcp_comptes_regionaux_2024",
        "title": "HCP — Comptes régionaux 2024",
        "organization": "Haut-Commissariat au Plan du Maroc",
        "url": "https://www.hcp.ma/file/248487/",
        "downloadUrl": "https://www.hcp.ma/file/248487/",
        "file": "hcp_comptes_regionaux_2024.pdf",
        "reference": "Annexe 1, tableaux 1, 2, 5 et 6 (pages PDF 12 à 14)",
        "scope": "régional et national",
        "license": "Données publiques officielles du HCP",
        "note": "Les résultats 2024 sont publiés comme « données semi-définitives » par le HCP. Les enclaves territoriales ne sont pas rattachées à une région : les sommes régionales peuvent différer légèrement du total national.",
    },
    {
        "id": "src_hcp_maroc_en_chiffres_2025",
        "title": "HCP — Le Maroc en chiffres 2025",
        "organization": "Haut-Commissariat au Plan du Maroc (données ministérielles)",
        "url": "https://hcp.ma/file/246113",
        "downloadUrl": "https://hcp.ma/file/246113",
        "file": "hcp_maroc_en_chiffres_2025.pdf",
        "reference": "Tableaux « Débarquements… » p. 59-60, « Production de l'eau potable… » p. 69-70, « Capacité en lit… » p. 100, « Nuitées touristiques… » p. 101",
        "scope": "régional et national",
        "license": "Données publiques officielles du HCP",
        "note": "Agrège des données produites par le Ministère du Tourisme, le Ministère de l'Agriculture et de la Pêche maritime et l'ONEE. Les astérisques (*) et (R) sont ceux de la publication source.",
    },
    {
        "id": "src_hcp_indicateurs_sociaux_2026",
        "title": "HCP — Les indicateurs sociaux du Maroc, édition 2026",
        "organization": "Haut-Commissariat au Plan du Maroc (et Ministère de la Santé)",
        "url": "https://hcp.ma/file/248623",
        "downloadUrl": "https://hcp.ma/file/248623",
        "file": "hcp_indicateurs_sociaux_2026.pdf",
        "reference": "Tableaux 1.5 (p. 28), 1.16 (p. 33), 1.18.a (p. 35), 2.29 (p. 98), 4.9 (p. 176), 4.37 (p. 194) ; figure 8 (p. 113)",
        "scope": "régional et national",
        "license": "Données publiques officielles du HCP",
        "note": "Synthèse officielle du RGPH 2024, de l'Enquête nationale sur l'emploi (ENE), de l'ENPS 2018 et des registres du Ministère de la Santé.",
    },
    {
        "id": "src_hcp_geojson_rgph2024",
        "title": "HCP — Limites administratives des 12 régions (RGPH 2024)",
        "organization": "Haut-Commissariat au Plan du Maroc",
        "url": "https://tilesbis.rgphapps.ma/data/n2024r.json",
        "downloadUrl": "https://github.com/i-emek/Morocco-Geospatial-Visualisations/blob/main/data/rgph-2024/regions.geojson",
        "file": "hcp_rgph2024_regions.geojson",
        "reference": "Géométries vectorielles officielles RGPH 2024 redistribuées au format GeoJSON par i-emek/Morocco-Geospatial-Visualisations",
        "scope": "régional",
        "license": "Données géographiques publiques HCP",
        "note": "Utilisé uniquement pour le dessin de la carte ; aucune statistique n'est extraite de ce fichier.",
    },
    {
        "id": "src_worldbank_wdi",
        "title": "Banque mondiale — World Development Indicators (API officielle)",
        "organization": "The World Bank",
        "url": "https://api.worldbank.org/v2/country/MAR/indicator/",
        "downloadUrl": "https://api.worldbank.org/v2/country/MAR/indicator/",
        "file": "worldbank/*.json",
        "reference": "API v2, pays MAR, série temporelle 2000-2026, indicateur précisé sur chaque fiche",
        "scope": "national",
        "license": "CC BY 4.0 (Banque mondiale)",
        "note": "Séries nationales uniquement. Aucune désagrégation régionale n'est réalisée. Certaines séries (chômage, participation) sont des estimations modélisées de l'OIT et ne sont pas comparables telles quelles aux taux régionaux du HCP.",
    },
]

# --------------------------------------------------------------------------- #
# Catalogue des indicateurs
# --------------------------------------------------------------------------- #

THEMES = [
    {"id": "population", "label": "Population"},
    {"id": "emploi", "label": "Emploi"},
    {"id": "education", "label": "Éducation"},
    {"id": "sante", "label": "Santé"},
    {"id": "climat", "label": "Climat"},
    {"id": "eau", "label": "Eau"},
    {"id": "agriculture", "label": "Agriculture & pêche"},
    {"id": "tourisme", "label": "Tourisme"},
    {"id": "economie", "label": "Économie"},
]


def indicator(
    id: str,
    label: str,
    theme: str,
    unit: str,
    scope: str,
    sourceId: str,
    definition: str,
    limitations: str,
    *,
    sourceUrl: str | None = None,
    sourceDetail: str = "",
    obsoleteAfter: int | None = None,
    provisional: bool = False,
    derived: bool = False,
    wbCode: str | None = None,
    decimalsRecommended: int = 1,
) -> dict[str, Any]:
    src = next(s for s in SOURCES if s["id"] == sourceId)
    return {
        "id": id,
        "label": label,
        "theme": theme,
        "unit": unit,
        "scope": scope,
        "sourceId": sourceId,
        "sourceUrl": sourceUrl or src["url"],
        "sourceDetail": sourceDetail,
        "definition": definition,
        "limitations": limitations,
        "obsoleteAfter": obsoleteAfter,
        "provisional": provisional,
        "derived": derived,
        "wbCode": wbCode,
        "decimalsRecommended": decimalsRecommended,
    }


INDICATORS = [
    # --- Régionaux : population ---
    indicator(
        "reg_population_legale", "Population légale", "population", "habitants", "regional",
        "src_hcp_rgph2024",
        "Nombre d'habitants légalement recensés au 1er septembre 2024 par le HCP (décret n° 2.24.1009).",
        "Donnée de recensement ponctuelle ; elle ne décrit pas l'évolution annuelle entre deux recensements. "
        "La somme des 12 régions égalait exactement la population légale nationale en 2024 (36 828 330 habitants).",
        sourceDetail="Excel officiel, lignes 8 à 20 (colonne « Population »)",
        decimalsRecommended=0,
    ),
    indicator(
        "reg_menages", "Nombre de ménages", "population", "ménages", "regional",
        "src_hcp_rgph2024",
        "Nombre de ménages recensés au 1er septembre 2024 selon le RGPH 2024.",
        "Un ménage peut comprendre une ou plusieurs personnes ; cet indicateur ne mesure pas la taille moyenne des ménages.",
        sourceDetail="Excel officiel, lignes 8 à 20 (colonne « Ménages »)",
        decimalsRecommended=0,
    ),
    indicator(
        "reg_taux_urbanisation", "Taux d'urbanisation", "population", "%", "regional",
        "src_hcp_indicateurs_sociaux_2026",
        "Part de la population résidant en milieu urbain selon la classification administrative du RGPH.",
        "La définition du milieu urbain est administrative et peut varier d'un recensement à l'autre.",
        sourceDetail="Tableau 1.5, page 28 (HCP, RGPH 2014 et 2024)",
    ),
    indicator(
        "reg_accroissement_annuel", "Accroissement annuel moyen 2014-2024", "population", "%/an", "regional",
        "src_hcp_indicateurs_sociaux_2026",
        "Taux d'accroissement annuel moyen de la population entre les recensements RGPH 2014 et RGPH 2024.",
        "Moyenne géométrique sur une période de dix ans : elle ne reflète pas les variations annuelles et n'est pas une projection.",
        sourceDetail="Tableau 1.16, page 33 (HCP, RGPH 2024)",
    ),
    indicator(
        "reg_isf", "Indice synthétique de fécondité", "population", "enfants par femme", "regional",
        "src_hcp_indicateurs_sociaux_2026",
        "Nombre moyen d'enfants qu'aurait une femme en survivant jusqu'à la fin de sa période de fécondité aux taux de 2024.",
        "Indicateur synthétique calculé à partir des taux de fécondité par âge ; sensible aux changements de calendrier des naissances.",
        sourceDetail="Tableau 1.18.a, page 35 (HCP, RGPH 2024, colonne « National » au sens régional)",
    ),
    # --- Régionaux : emploi ---
    indicator(
        "reg_taux_activite", "Taux d'activité (15 ans et plus)", "emploi", "%", "regional",
        "src_hcp_indicateurs_sociaux_2026",
        "Part de la population âgée de 15 ans et plus qui est active (occupée ou en recherche d'emploi), milieu urbain et rural confondus.",
        "Le HCP publie les trois régions du sud (Guelmim-Oued Noun, Laâyoune-Sakia El Hamra, Dakhla-Oued Ed-Dahab) "
        "uniquement en regroupement « Régions du Sud » : aucune valeur régionale individuelle n'est donc affichée pour ces trois régions. "
        "Les données 2020-2024 proviennent de l'Enquête nationale sur l'emploi (ENE) et ne sont pas comparables aux estimations modélisées de la Banque mondiale.",
        sourceDetail="Tableau 2.29, page 98 (HCP, Enquête nationale sur l'emploi)",
    ),
    indicator(
        "reg_taux_chomage", "Taux de chômage (15 ans et plus)", "emploi", "%", "regional",
        "src_hcp_indicateurs_sociaux_2026",
        "Part des actifs sans emploi, disponibles et en recherche active, parmi la population active de 15 ans et plus (urbain + rural).",
        "Le HCP regroupe les trois régions du sud sous « Régions du Sud » : aucune valeur individuelle n'est publiée pour Guelmim-Oued Noun, "
        "Laâyoune-Sakia El Hamra et Dakhla-Oued Ed-Dahab. Méthodologie ENE ; non comparable aux séries OIT/Banque mondiale.",
        sourceDetail="Tableau 2.29, page 98 (HCP, Enquête nationale sur l'emploi)",
    ),
    # --- Régionaux : éducation ---
    indicator(
        "reg_alphabetisation", "Taux d'alphabétisation des adultes", "education", "%", "regional",
        "src_hcp_indicateurs_sociaux_2026",
        "Part de la population âgée de 15 ans et plus sachant lire, écrire et compter (RGPH 2024).",
        "Valeurs lues sur la figure 8 page 113 du HCP (graphique publié, arrondi au dixième de point) ; "
        "la source ne publie pas de tableau numérique correspondant. À utiliser avec cette réserve.",
        sourceDetail="Figure 8, page 113 (HCP, RGPH 2024)",
    ),
    # --- Régionaux : santé ---
    indicator(
        "reg_medecins", "Médecins (secteur public et privé)", "sante", "médecins", "regional",
        "src_hcp_indicateurs_sociaux_2026",
        "Effectif total des médecins exerçant dans le secteur public et le secteur privé par région.",
        "Effectifs administratifs au 31 décembre de l'année de référence ; ils ne distinguent pas les spécialités ni le temps de travail, "
        "et ne mesurent pas l'accessibilité géographique effective aux soins.",
        sourceDetail="Tableau 4.9, page 176 (Ministère de la Santé et de la Protection sociale)",
        decimalsRecommended=0,
    ),
    indicator(
        "reg_habitants_par_medecin", "Habitants par médecin", "sante", "habitants par médecin", "regional",
        "src_hcp_indicateurs_sociaux_2026",
        "Ratio obtenu en divisant la population légale régionale (RGPH 2024) par l'effectif des médecins publics et privés (2024).",
        "Indicateur dérivé calculé à partir de deux sources officielles HCP : population RGPH 2024 / médecins 2024 (Tableau 4.9). "
        "Ratio moyen régional : il masque les disparités intra-régionales et ne mesure pas le nombre de médecins en exercice effectif ni leur spécialité.",
        sourceDetail="Calcul documenté : Population légale RGPH 2024 ÷ Médecins 2024 (Tableau 4.9) ; cohérent avec la figure 1 page 159 du HCP",
        derived=True,
        decimalsRecommended=0,
    ),
    indicator(
        "reg_retard_croissance_2018", "Retard de croissance chez les enfants de moins de 5 ans", "sante", "%", "regional",
        "src_hcp_indicateurs_sociaux_2026",
        "Proportion d'enfants de moins de 5 ans présentant un retard de croissance (taille pour âge inférieure à -2 écarts-types OMS), ENPS 2018.",
        "DONNÉE ANCIENNE (2018) : enquête menée avant le RGPH 2024 et avant la crise sanitaire ; "
        "elle ne reflète pas la situation actuelle et ne peut pas être comparée directement aux données 2024. "
        "Le HCP ne publie pas d'estimation régionale plus récente pour cet indicateur.",
        sourceDetail="Tableau 4.37, page 194 (Ministère de la Santé, ENPS 2018)",
        obsoleteAfter=2020,
    ),
    # --- Régionaux : économie ---
    indicator(
        "reg_pib", "Produit intérieur brut régional (prix courants)", "economie", "millions de DH", "regional",
        "src_hcp_comptes_regionaux_2024",
        "Valeur de la production finale de biens et services à prix courants dans la région, en millions de dirhams.",
        "Les valeurs 2024 sont semi-définitives selon le HCP. Les « enclaves territoriales » (1 471 millions de DH en 2024) "
        "ne sont pas attribuées aux régions : la somme des régions est légèrement inférieure au PIB national (1 614 569 millions de DH).",
        sourceDetail="Annexe 1, tableau « Produit intérieur brut par région », page PDF 12",
        provisional=True,
        decimalsRecommended=0,
    ),
    indicator(
        "reg_pib_par_habitant", "PIB régional par habitant", "economie", "DH", "regional",
        "src_hcp_comptes_regionaux_2024",
        "PIB régional à prix courants divisé par la population de la région (DH par habitant).",
        "Les valeurs 2024 sont semi-définitives. C'est un ratio de richesse moyenne, pas une mesure de revenu individuel "
        "ni d'inégalités ; les écarts entre régions reflètent aussi les flux de travailleurs et de touristes.",
        sourceDetail="Annexe 1, tableau « Produit intérieur brut par région », colonne « PIB par tête », page PDF 12",
        provisional=True,
        decimalsRecommended=0,
    ),
    indicator(
        "reg_croissance_pib", "Croissance du PIB régional en volume", "economie", "%", "regional",
        "src_hcp_comptes_regionaux_2024",
        "Taux de variation annuel du PIB régional à prix constants (en volume) par rapport à l'année précédente.",
        "Les valeurs 2024 sont semi-définitives ; la croissance en volume diffère de l'évolution du PIB à prix courants.",
        sourceDetail="Annexe 1, tableau « Croissance du Produit intérieur brut par région », page PDF 12",
        provisional=True,
    ),
    indicator(
        "reg_part_primaire", "Part des activités primaires dans le PIB régional", "agriculture", "%", "regional",
        "src_hcp_comptes_regionaux_2024",
        "Part de la valeur ajoutée de l'agriculture et de la pêche dans le PIB régional à prix courants.",
        "Les valeurs 2024 sont semi-définitives. Une part élevée indique une spécialisation économique, "
        "pas nécessairement une forte productivité ; les résultats agricoles varient fortement selon la pluviométrie.",
        sourceDetail="Annexe 1, tableau « Structure du PIB par secteur d'activité et par région », page PDF 14",
        provisional=True,
    ),
    indicator(
        "reg_part_secondaire", "Part des activités secondaires dans le PIB régional", "economie", "%", "regional",
        "src_hcp_comptes_regionaux_2024",
        "Part de l'industrie manufacturière, des mines, de l'électricité, de l'eau et de la construction dans le PIB régional.",
        "Les valeurs 2024 sont semi-définitives ; la structure sectorielle est calculée à prix courants.",
        sourceDetail="Annexe 1, tableau « Structure du PIB par secteur d'activité et par région », page PDF 14",
        provisional=True,
    ),
    indicator(
        "reg_part_tertiaire", "Part des activités tertiaires dans le PIB régional", "economie", "%", "regional",
        "src_hcp_comptes_regionaux_2024",
        "Part du commerce, du tourisme et des services marchands et non marchands dans le PIB régional.",
        "Les valeurs 2024 sont semi-définitives ; le tertiaire inclut les services publics non marchands.",
        sourceDetail="Annexe 1, tableau « Structure du PIB par secteur d'activité et par région », page PDF 14",
        provisional=True,
    ),
    indicator(
        "reg_dcfm_par_tete", "Consommation finale des ménages par habitant", "economie", "DH", "regional",
        "src_hcp_comptes_regionaux_2024",
        "Dépenses de consommation finale des ménages (DCFM) par habitant, à prix courants (DH).",
        "Les valeurs 2024 sont semi-définitives. Mesure une moyenne régionale et non la consommation par ménage ; "
        "elle ne renseigne pas sur la répartition sociale à l'intérieur d'une région.",
        sourceDetail="Annexe 1, tableau « Dépenses de consommation finale des ménages par région », page PDF 14",
        provisional=True,
        decimalsRecommended=0,
    ),
    # --- Régionaux : tourisme ---
    indicator(
        "reg_nuitees_touristiques", "Nuitées touristiques en établissements classés", "tourisme", "milliers de nuitées", "regional",
        "src_hcp_maroc_en_chiffres_2025",
        "Nombre de nuitées réalisées dans les établissements touristiques classés, en milliers (source : Ministère du Tourisme).",
        "Couvre uniquement les établissements classés : exclut l'hébergement non classé, la location saisonnière "
        "et les séjours chez l'habitant. Une nuitée correspond à une nuit passée par un client, pas à un touriste distinct. "
        "Les valeurs 2024 sont marquées (*) dans la publication source.",
        sourceDetail="Tableau « Nuitées touristiques par région », page 101 (Ministère du Tourisme, via HCP)",
        provisional=True,
        decimalsRecommended=0,
    ),
    indicator(
        "reg_capacite_lits", "Capacité en lit des établissements classés", "tourisme", "lits", "regional",
        "src_hcp_maroc_en_chiffres_2025",
        "Nombre total de lits offerts par les établissements touristiques classés par région (source : Ministère du Tourisme / SMT).",
        "Capacité théorique déclarée, pas taux d'occupation. Exclut les hébergements non classés. "
        "Les valeurs 2024 sont marquées (*) dans la publication source.",
        sourceDetail="Tableau « Capacité en lit des établissements classés par région », page 100 (Ministère du Tourisme, via HCP)",
        provisional=True,
        decimalsRecommended=0,
    ),
    # --- Régionaux : eau ---
    indicator(
        "reg_eau_potable", "Production d'eau potable", "eau", "milliers de m³", "regional",
        "src_hcp_maroc_en_chiffres_2025",
        "Volume annuel d'eau potable produit par région, en milliers de m³ (source : ONEE).",
        "Dernière année publiée : 2023. Couvre la production de l'ONEE et ne représente pas l'ensemble des prélèvements "
        "ni les ressources en eau disponibles ; ne permet pas de conclure à un stress hydrique régional.",
        sourceDetail="Tableau « Production de l'eau potable par région et province », pages 69-70 (ONEE, via HCP)",
        obsoleteAfter=2022,
        decimalsRecommended=0,
    ),
    # --- Régionaux : agriculture & pêche ---
    indicator(
        "reg_debarquements_peche", "Débarquements de pêche côtière et artisanale", "agriculture", "tonnes", "regional",
        "src_hcp_maroc_en_chiffres_2025",
        "Volume des produits de la pêche côtière et artisanale débarqués dans les ports de la région, en tonnes.",
        "Uniquement les débarquements côtiers et artisanaux : exclut la pêche hauturière et l'aquaculture. "
        "Fès-Meknès, Béni Mellal-Khénifra et Drâa-Tafilalet n'ont aucun débarquement publié (« Donnée non disponible »). "
        "Valeurs 2024 marquées (*), 2023 marquées (R) dans la publication source.",
        sourceDetail="Tableau « Débarquements des produits de la pêche côtière et artisanale par région », pages 59-60 (Ministère de l'Agriculture et de la Pêche maritime, via HCP)",
        provisional=True,
        decimalsRecommended=0,
    ),
]

# Indicateurs nationaux publiés directement par le HCP (repères officiels, même périmètre que les séries régionales)
HCP_NATIONAL_INDICATORS = [
    ("nat_hcp_population", "Population légale (HCP)", "population", "habitants", "src_hcp_rgph2024",
     "Population légale totale du Royaume au 1er septembre 2024 selon le décret n° 2.24.1009 (12 régions + enclaves territoriales).",
     "Inclut 148 152 étrangers ; la somme des 12 régions égale exactement ce total national (36 828 330 habitants).",
     "Excel officiel, ligne 8 « Ensemble du territoire national »", 0),
    ("nat_hcp_menages", "Ménages (HCP)", "population", "ménages", "src_hcp_rgph2024",
     "Nombre total de ménages au 1er septembre 2024 (RGPH 2024).",
     "Total national incluant les enclaves territoriales.", "Excel officiel, ligne 8, colonne « Ménages »", 0),
    ("nat_hcp_taux_urbanisation", "Taux d'urbanisation (HCP)", "population", "%", "src_hcp_indicateurs_sociaux_2026",
     "Part de la population résidant en milieu urbain selon le RGPH 2024.",
     "Définition administrative du milieu urbain.", "Tableau 1.4, page 28", 1),
    ("nat_hcp_isf", "Indice synthétique de fécondité (HCP)", "population", "enfants par femme", "src_hcp_indicateurs_sociaux_2026",
     "Indice synthétique de fécondité national issu du RGPH 2024.",
     "Indicateur synthétique ; sensible au calendrier des naissances.", "Tableau 1.18.a, ligne « Total », page 35", 2),
    ("nat_hcp_taux_activite", "Taux d'activité national (HCP)", "emploi", "%", "src_hcp_indicateurs_sociaux_2026",
     "Taux d'activité national (15 ans et plus, urbain + rural) mesuré par l'Enquête nationale sur l'emploi.",
     "Méthodologie ENE ; non comparable aux estimations modélisées de l'OIT.", "Tableau 2.29, ligne « Total », page 98", 1),
    ("nat_hcp_chomage", "Taux de chômage national (HCP)", "emploi", "%", "src_hcp_indicateurs_sociaux_2026",
     "Taux de chômage national (15 ans et plus, urbain + rural) mesuré par l'Enquête nationale sur l'emploi.",
     "Méthodologie ENE ; non comparable aux estimations modélisées de l'OIT / Banque mondiale.", "Tableau 2.29, ligne « Total », page 98", 1),
    ("nat_hcp_alphabetisation", "Taux d'alphabétisation des adultes (HCP)", "education", "%", "src_hcp_indicateurs_sociaux_2026",
     "Part de la population de 15 ans et plus sachant lire, écrire et compter (RGPH 2024).",
     "Valeur lue sur l'infographie/figure 8 page 113 du HCP.", "Figure 8, repère « National », page 113", 1),
    ("nat_hcp_medecins", "Médecins (HCP / Ministère de la Santé)", "sante", "médecins", "src_hcp_indicateurs_sociaux_2026",
     "Effectif national des médecins du secteur public et privé.",
     "Effectifs administratifs ; ne renseignent pas sur la répartition territoriale ni les spécialités.", "Tableau 4.9, ligne « Total », page 176", 0),
    ("nat_hcp_retard_croissance_2018", "Retard de croissance des enfants (HCP, 2018)", "sante", "%", "src_hcp_indicateurs_sociaux_2026",
     "Proportion nationale d'enfants de moins de 5 ans avec un retard de croissance (ENPS 2018).",
     "DONNÉE ANCIENNE (2018) : antérieure au RGPH 2024, ne décrit pas la situation actuelle.",
     "Tableau 4.37, ligne « National », page 194", 1),
    ("nat_hcp_pib", "PIB national à prix courants (HCP)", "economie", "millions de DH", "src_hcp_comptes_regionaux_2024",
     "Produit intérieur brut national aux prix courants, en millions de dirhams.",
     "Les valeurs 2024 sont semi-définitives selon le HCP.", "Annexe 1, tableau « Produit intérieur brut par région », ligne « Total », page PDF 12", 0),
    ("nat_hcp_pib_par_habitant", "PIB national par habitant (HCP)", "economie", "DH", "src_hcp_comptes_regionaux_2024",
     "PIB national à prix courants par habitant (DH).",
     "Les valeurs 2024 sont semi-définitives ; moyenne nationale, pas un revenu individuel.",
     "Annexe 1, tableau « Produit intérieur brut par région », ligne « Total », page PDF 12", 0),
    ("nat_hcp_croissance_pib", "Croissance du PIB national en volume (HCP)", "economie", "%", "src_hcp_comptes_regionaux_2024",
     "Taux de croissance annuel du PIB national en volume.",
     "Les valeurs 2024 sont semi-définitives.", "Annexe 1, tableau « Croissance du PIB par région », ligne « Total », page PDF 12", 1),
    ("nat_hcp_nuitees", "Nuitées touristiques nationales (HCP)", "tourisme", "milliers de nuitées", "src_hcp_maroc_en_chiffres_2025",
     "Total national des nuitées dans les établissements touristiques classés.",
     "Établissements classés uniquement ; 2024 marqué (*) dans la source.", "Tableau « Nuitées touristiques par région », ligne « Total », page 101", 0),
    ("nat_hcp_capacite_lits", "Capacité en lit nationale (HCP)", "tourisme", "lits", "src_hcp_maroc_en_chiffres_2025",
     "Capacité totale en lits des établissements touristiques classés.",
     "Capacité théorique déclarée ; 2024 marqué (*) dans la source.", "Tableau « Capacité en lit… », ligne « Total », page 100", 0),
    ("nat_hcp_eau_potable", "Production nationale d'eau potable (HCP / ONEE)", "eau", "milliers de m³", "src_hcp_maroc_en_chiffres_2025",
     "Volume national annuel d'eau potable produit par l'ONEE.",
     "Dernière année publiée : 2023 ; ne représente pas les ressources en eau totales.", "Tableau « Production de l'eau potable… », ligne « Ensemble », page 70", 0),
    ("nat_hcp_debarquements_peche", "Débarquements nationaux de pêche (HCP)", "agriculture", "tonnes", "src_hcp_maroc_en_chiffres_2025",
     "Total national des débarquements de pêche côtière et artisanale.",
     "Exclut la pêche hauturière et l'aquaculture ; 2024 marqué (*) dans la source.",
     "Tableau « Débarquements… », ligne « Total », page 60", 0),
]

for _id, _label, _theme, _unit, _src, _def, _lim, _detail, _dec in HCP_NATIONAL_INDICATORS:
    INDICATORS.append(indicator(
        _id, _label, _theme, _unit, "national", _src, _def, _lim,
        sourceDetail=_detail, decimalsRecommended=_dec,
    ))

# Indicateurs nationaux (Banque mondiale) — code officiel, libellé, thème, unité, définition, limites
WB_INDICATORS = [
    ("nat_population", "Population totale (Banque mondiale)", "population", "habitants", "SP.POP.TOTL",
     "Estimation de la population résidente totale du Maroc par la Banque mondiale.",
     "Série nationale annuelle ; peut différer de la population légale du RGPH 2024 (36 828 330 habitants) en raison des méthodes d'estimation.", 0),
    ("nat_urbanisation", "Part de la population urbaine (Banque mondiale)", "population", "%", "SP.URB.TOTL.IN.ZS",
     "Part de la population estimée urbaine selon la définition nationale.",
     "Série modélisée par la Banque mondiale ; non comparable sans précaution au taux régional du RGPH.", 1),
    ("nat_fertility", "Indice synthétique de fécondité (Banque mondiale)", "population", "naissances par femme", "SP.DYN.TFRT.IN",
     "Nombre moyen de naissances par femme estimé par la Banque mondiale.",
     "Estimation annuelle ; le RGPH 2024 du HCP publie 1,97 enfant par femme.", 2),
    ("nat_esperance_vie", "Espérance de vie à la naissance", "sante", "années", "SP.DYN.LE00.IN",
     "Nombre d'années qu'un nouveau-né pourrait vivre si les taux de mortalité par âge de l'année restaient constants.",
     "Estimation nationale ; aucune valeur régionale récente selon le découpage en 12 régions n'est publiée par le HCP.", 1),
    ("nat_mortalite_moins5", "Mortalité des enfants de moins de 5 ans", "sante", "décès pour 1 000 naissances vivantes", "SH.DYN.MORT",
     "Quotient de mortalité infanto-juvénile estimé par la Banque mondiale / UN IGME.",
     "Estimation modélisée ; ne remplace pas les enquêtes sanitaires nationales (ENPS).", 1),
    ("nat_medecins_1000", "Médecins pour 1 000 habitants", "sante", "médecins pour 1 000 hab.", "SH.MED.PHYS.ZS",
     "Densité nationale de médecins estimée par la Banque mondiale / OMS.",
     "Dernières Observations disponibles potentiellement anciennes : vérifier l'année affichée sur chaque fiche.", 2),
    ("nat_chomage", "Taux de chômage (estimation OIT)", "emploi", "% de la main-d'œuvre", "SL.UEM.TOTL.ZS",
     "Taux de chômage modélisé selon la définition de l'OIT (Banque mondiale).",
     "Estimation modélisée : n'est pas directement comparable au taux de chômage régional mesuré par l'ENE du HCP.", 1),
    ("nat_participation_femmes", "Parité de participation au marché du travail", "emploi", "%", "SL.TLF.CACT.FM.ZS",
     "Rapport entre le taux de participation des femmes et celui des hommes (15 ans et plus), estimation OIT.",
     "Un indice de 100 indique une parité ; estimation modélisée.", 1),
    ("nat_alphabetisation", "Taux d'alphabétisation des adultes (15 ans et plus)", "education", "%", "SE.ADT.LITR.ZS",
     "Part de la population de 15 ans et plus sachant lire et écrire (Banque mondiale / UNESCO).",
     "Dernière observation disponible potentiellement ancienne : l'année est toujours indiquée. Le RGPH 2024 du HCP donne 72,1 %.", 1),
    ("nat_duree_scolarite", "Durée moyenne de scolarisation", "education", "années", "SE.SCH.LIFE",
     "Nombre d'années d'études qu'un enfant scolarisé aujourd'hui devrait accomplir (primaire à supérieur).",
     "Projection fondée sur les taux de scolarisation courants ; pas une durée effectivement observée.", 1),
    ("nat_pib_par_habitant", "PIB par habitant (USD courants)", "economie", "USD courants", "NY.GDP.PCAP.CD",
     "Produit intérieur brut en dollars US courants divisé par la population totale.",
     "Converti à prix courants : les variations incluent les effets de change et d'inflation ; ne mesure pas les revenus individuels.", 0),
    ("nat_croissance_pib", "Croissance du PIB réel", "economie", "%", "NY.GDP.MKTP.KD.ZG",
     "Taux de variation annuel du PIB à prix constants (volume).",
     "Série nationale ; le HCP publie une croissance 2024 de 4,4 % dans les Comptes régionaux.", 1),
    ("nat_energie_par_habitant", "Consommation d'énergie primaire par habitant", "climat", "kg d'équivalent pétrole par habitant", "EG.USE.PCAP.KG.OE",
     "Consommation d'énergie primaire par habitant, en kilogrammes d'équivalent pétrole (Banque mondiale / IEA).",
     "Agrégat national de consommation d'énergie, pas d'émissions de gaz à effet de serre ; aucune ventilation régionale n'est publiée ici.", 0),
    ("nat_electricite_renouvelable", "Part des renouvelables dans la production électrique", "climat", "%", "EG.ELC.RNEW.ZS",
     "Part de l'électricité produite à partir de sources renouvelables (hydraulique, éolien, solaire) dans la production totale.",
     "Indicateur de production, pas de consommation finale ; ne couvre pas les objectifs de capacité installée.", 1),
    ("nat_acces_electricite", "Accès à l'électricité", "climat", "% de la population", "EG.ELC.ACCS.ZS",
     "Part de la population ayant accès à l'électricité (Banque mondiale / IEA).",
     "Estimation nationale ; l'accès ne renseigne pas sur la qualité ni la continuité de la fourniture.", 1),
    ("nat_pm25", "Exposition moyenne aux particules fines PM2,5", "climat", "µg/m³", "EN.ATM.PM25.MC.M3",
     "Concentration annuelle moyenne estimée de particules fines de diamètre inférieur à 2,5 µm.",
     "Estimation par modélisation satellitaire ; moyenne nationale qui masque les pics urbains et industriels.", 1),
    ("nat_eau_prelevements", "Prélèvements annuels d'eau douce", "eau", "milliards de m³", "ER.H2O.FWTL.K3",
     "Volume total annuel d'eau douce prélevé pour l'agriculture, l'industrie et les usages domestiques (FAO AQUASTAT).",
     "Agrégat national ; ne mesure pas les ressources renouvelables disponibles ni le stress hydrique par bassin.", 2),
    ("nat_agriculture_pib", "Valeur ajoutée de l'agriculture, foresterie et pêche", "agriculture", "% du PIB", "NV.AGR.TOTL.ZS",
     "Part de l'agriculture, de la foresterie et de la pêche dans le PIB national à prix courants.",
     "Très sensible aux conditions climatiques annuelles ; agrégat national qui masque les spécialisations régionales.", 1),
    ("nat_terres_arables", "Terres arables par habitant", "agriculture", "hectares par habitant", "AG.LND.ARBL.HA.PC",
     "Surface de terres arables divisée par la population totale (FAO).",
     "La surface arable n'inclut pas les pâturages permanents ni les cultures pérennes ; ratio national.", 2),
    ("nat_arrivees_touristes", "Arrivées de touristes internationaux", "tourisme", "arrivées", "ST.INT.ARVL",
     "Nombre de touristes internationaux entrés au Maroc au cours de l'année (Banque mondiale / OMT).",
     "Compte des entrées, pas des nuitées ni des recettes ; concept différent des nuitées régionales en établissements classés du HCP.", 0),
]

for _id, _label, _theme, _unit, _code, _def, _lim, _dec in WB_INDICATORS:
    INDICATORS.append(indicator(
        _id, _label, _theme, _unit, "national", "src_worldbank_wdi", _def, _lim,
        sourceUrl=f"https://api.worldbank.org/v2/country/MAR/indicator/{_code}?format=json",
        sourceDetail=f"Banque mondiale, WDI, indicateur {_code}, pays MAR (série 2000-2026)",
        wbCode=_code,
        decimalsRecommended=_dec,
    ))

# --------------------------------------------------------------------------- #
# Utilitaires de lecture des fichiers officiels
# --------------------------------------------------------------------------- #


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def norm_text(s: str) -> str:
    s = s.replace("\u00a0", " ").replace("ـ", "")
    return re.sub(r"\s+", " ", s).strip()


def compact(s: str) -> str:
    """Normalise un libellé pour le rapprochement robuste des noms de régions du PDF."""
    s = s.replace("œ", "oe").replace("æ", "ae")
    s = "".join(c for c in unicodedata.normalize("NFD", s.lower()) if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]", "", s)


ALIAS_COMPACT = sorted(
    [(compact(a), rid) for a, rid in REGION_ALIASES.items()],
    key=lambda pair: len(pair[0]),
    reverse=True,
)
NUM_WORD_RE = re.compile(r"^(-?\d[\d,]*(?:[A-Za-z*]|R)?|,\d+)$")


class PdfRow:
    """Une ligne d'un tableau PDF, avec positionnement des groupes numériques."""

    def __init__(self, words: list[dict[str, Any]]) -> None:
        self.words = sorted(words, key=lambda w: w["x0"])
        self.text = norm_text(" ".join(w["text"] for w in self.words))
        self.regionId: str | None = None
        self.aliasEndX: float | None = None
        # Regroupement des fragments numériques voisins (espaces de milliers ou virgule décimale)
        self.numbers: list[tuple[float, float]] = []  # (valeur, x0)
        groups: list[list[dict[str, Any]]] = []
        cur: list[dict[str, Any]] = []
        for w in self.words:
            if NUM_WORD_RE.match(w["text"]):
                if cur and w["x0"] - cur[-1]["x1"] <= 6:
                    cur.append(w)
                else:
                    if cur:
                        groups.append(cur)
                    cur = [w]
            else:
                if cur:
                    groups.append(cur)
                    cur = []
        if cur:
            groups.append(cur)
        for g in groups:
            raw = re.sub(r"[A-Za-z*]", "", "".join(w["text"] for w in g)).replace(",", ".")
            try:
                self.numbers.append((float(raw), g[0]["x0"]))
            except ValueError:
                continue
        self._detect_region()

    def _detect_region(self) -> None:
        # Ignorer un éventuel numéro d'ordre en début de ligne (« 1  Tanger-... »)
        start = 0
        if start < len(self.words) and re.fullmatch(r"\d{1,2}", self.words[start]["text"]):
            start += 1
        acc = ""
        for i in range(start, len(self.words)):
            w = self.words[i]
            if re.search(r"[\u0600-\u06FF]", w["text"]):
                break
            acc = compact(w["text"]) if not acc else acc + compact(w["text"])
            for calias, rid in ALIAS_COMPACT:
                if acc == calias:
                    self.regionId = rid
                    self.aliasEndX = w["x1"]
                    return
            if not any(calias.startswith(acc) for calias, _ in ALIAS_COMPACT):
                break

    @property
    def allNumbers(self) -> list[float]:
        return [v for v, _ in self.numbers]

    def numsAfterAlias(self) -> list[float]:
        if self.aliasEndX is None:
            return []
        return [v for v, x in self.numbers if x >= self.aliasEndX - 2]

    @property
    def isTotalLine(self) -> bool:
        c = compact(self.text)
        return c.startswith("total") or c.startswith("ensemble")

    @property
    def isIgnoredLine(self) -> bool:
        """Ligne de total ou d'enclaves territoriales (à ne pas attribuer à une région)."""
        return self.isTotalLine or "enclavesterritoriales" in compact(self.text)


def page_rows(page: Any) -> list[PdfRow]:
    """Découpe une page pdfplumber en lignes avec groupes numériques fiables."""
    words = page.extract_words(use_text_flow=False, keep_blank_chars=False)
    words = [w for w in words if norm_text(w["text"])]
    buckets: list[tuple[float, list[dict[str, Any]]]] = []
    for w in words:
        if buckets and abs(w["top"] - buckets[-1][0]) <= 2.5:
            buckets[-1][1].append(w)
        else:
            buckets.append((w["top"], [w]))
    return [PdfRow(ws) for _, ws in buckets]


def layout_table_rows(page: Any, expected_per_region: int, context: str) -> dict[str, list[float]]:
    """Lit un tableau PDF dont chaque ligne commence par un nom de région.

    Gère les noms de régions répartis sur deux lignes (ex. Tanger-Tétouan-Al / Hoceima).
    """
    result: dict[str, list[float]] = {}
    pending_region: str | None = None
    for row in page_rows(page):
        if row.isIgnoredLine:
            continue
        if row.regionId:
            nums = row.numsAfterAlias()
            if len(nums) >= expected_per_region:
                result[row.regionId] = nums[:expected_per_region]
                pending_region = None
                continue
            if not nums:
                pending_region = row.regionId
                continue
        if pending_region and row.allNumbers and len(row.allNumbers) >= expected_per_region:
            result[pending_region] = row.allNumbers[:expected_per_region]
            pending_region = None
    missing = set(REGION_BY_ID) - set(result)
    if missing:
        raise ValueError(f"{context} : régions manquantes {sorted(missing)}")
    return result


class Observations:
    def __init__(self) -> None:
        self.rows: list[dict[str, Any]] = []
        self._seen: set[tuple[str, str, int]] = set()

    def add(
        self, indicatorId: str, geoId: str, year: int, value: float | int,
        *, sourceUrl: str | None = None, sourceDetail: str | None = None,
        status: str | None = None,
    ) -> None:
        key = (indicatorId, geoId, year)
        if key in self._seen:
            raise ValueError(f"Observation dupliquée : {key}")
        if value is None or isinstance(value, bool) or not isinstance(value, (int, float)):
            raise ValueError(f"Valeur invalide pour {key} : {value!r}")
        if geoId != "MA" and geoId not in REGION_BY_ID:
            raise ValueError(f"Identifiant géographique inconnu : {geoId}")
        ind = next(i for i in INDICATORS if i["id"] == indicatorId)
        row: dict[str, Any] = {
            "indicatorId": indicatorId,
            "geoId": geoId,
            "year": year,
            "value": round(float(value), 6),
            "unit": ind["unit"],
            "scope": ind["scope"],
            "sourceId": ind["sourceId"],
        }
        if sourceUrl:
            row["sourceUrl"] = sourceUrl
        if sourceDetail:
            row["sourceDetail"] = sourceDetail
        if status:
            row["status"] = status
        self._seen.add(key)
        self.rows.append(row)

    def to_list(self) -> list[dict[str, Any]]:
        return sorted(self.rows, key=lambda r: (r["indicatorId"], r["geoId"], r["year"]))


# --------------------------------------------------------------------------- #
# 1. RGPH 2024 — population légale, ménages, urbain/rural
# --------------------------------------------------------------------------- #


def collect_rgph_excel(obs: Observations) -> None:
    path = RAW / "hcp_rgph2024_population_legale.xlsx"
    wb = openpyxl.load_workbook(path, data_only=True)
    ws = wb.active
    rows = list(ws.iter_rows(min_row=1, max_row=50, values_only=True))
    # Lignes 9-20 : population totale par région ; 22-33 : urbain ; 35-46 : rural
    by_code: dict[int, dict[str, Any]] = {}
    for idx in list(range(8, 20)) + list(range(21, 33)) + list(range(34, 46)):
        row = rows[idx]
        label = str(row[0] or "")
        code = row[6]
        if not isinstance(code, int) or code not in range(1, 13):
            continue
        entry = by_code.setdefault(code, {})
        if "milieu urbain" in label:
            entry["urbain"] = int(row[3])
        elif "milieu rural" in label:
            entry["rural"] = int(row[3])
        else:
            entry["population"] = int(row[3])
            entry["menages"] = int(row[4])
    assert len(by_code) == 12, f"RGPH Excel : {len(by_code)} régions lues"
    assert int(rows[7][3]) == 36828330 and int(rows[7][4]) == 9275038, "Total national RGPH incohérent"
    obs.add("nat_hcp_population", "MA", 2024, int(rows[7][3]))
    obs.add("nat_hcp_menages", "MA", 2024, int(rows[7][4]))
    for code, entry in by_code.items():
        rid = f"MA-{code:02d}"
        assert entry["urbain"] + entry["rural"] == entry["population"], f"Incohérence urbain/rural {rid}"
        obs.add("reg_population_legale", rid, 2024, entry["population"])
        obs.add("reg_menages", rid, 2024, entry["menages"])


# --------------------------------------------------------------------------- #
# 2. Indicateurs sociaux 2026 (HCP)
# --------------------------------------------------------------------------- #


def collect_indicateurs_sociaux(obs: Observations) -> None:
    path = RAW / "hcp_indicateurs_sociaux_2026.pdf"
    with pdfplumber.open(path) as pdf:
        # Tableau 1.5 : taux d'urbanisation 2014 & 2024 (2 nombres par région)
        urb: dict[str, list[float]] = {}
        for row in page_rows(pdf.pages[27]):
            if row.regionId and not row.isTotalLine and len(row.numsAfterAlias()) == 2:
                urb[row.regionId] = row.numsAfterAlias()
        assert len(urb) == 12, f"Tableau 1.5 : {len(urb)} régions"
        for rid, (v2014, v2024) in urb.items():
            obs.add("reg_taux_urbanisation", rid, 2014, v2014)
            obs.add("reg_taux_urbanisation", rid, 2024, v2024)

        # Tableau 1.16 : accroissement annuel moyen 2014-2024
        acc: dict[str, float] = {}
        for row in page_rows(pdf.pages[32]):
            if row.regionId and not row.isTotalLine and len(row.numsAfterAlias()) == 1:
                acc[row.regionId] = row.numsAfterAlias()[0]
        assert len(acc) == 12, f"Tableau 1.16 : {len(acc)} régions"
        for rid, val in acc.items():
            obs.add("reg_accroissement_annuel", rid, 2024, val)

        # Tableau 1.18.a : ISF (Urbain, Rural, Ensemble de la région)
        isf: dict[str, float] = {}
        for row in page_rows(pdf.pages[34]):
            if row.regionId and not row.isTotalLine and len(row.numsAfterAlias()) == 3:
                isf[row.regionId] = row.numsAfterAlias()[2]
        assert len(isf) == 12, f"Tableau 1.18.a : {len(isf)} régions"
        for rid, val in isf.items():
            obs.add("reg_isf", rid, 2024, val)

        # Tableau 2.29 : taux d'activité et de chômage 2020 / 2023 / 2024 (9 régions + « Régions du Sud »)
        emploi: dict[str, list[float]] = {}
        in_t229 = False
        for row in page_rows(pdf.pages[97]):
            if "Tableau 2.29" in row.text:
                in_t229 = True
                continue
            if "Tableau 2.30" in row.text:
                break
            if in_t229 and row.regionId and len(row.numsAfterAlias()) == 6:
                emploi[row.regionId] = row.numsAfterAlias()
        assert len(emploi) == 9, f"Tableau 2.29 : {len(emploi)} régions individuelles attendues"
        for rid, (a20, a23, a24, c20, c23, c24) in emploi.items():
            for year, val in zip((2020, 2023, 2024), (a20, a23, a24)):
                obs.add("reg_taux_activite", rid, year, val)
            for year, val in zip((2020, 2023, 2024), (c20, c23, c24)):
                obs.add("reg_taux_chomage", rid, year, val)

        # Figure 8 (p. 113) : taux d'alphabétisation par région (valeurs publiées dans le graphique, ordre croissant)
        alph = {
            "MA-05": 63.7, "MA-07": 67.3, "MA-08": 67.6, "MA-02": 68.4,
            "MA-03": 69.1, "MA-10": 70.5, "MA-09": 70.6, "MA-01": 74.4,
            "MA-04": 75.0, "MA-06": 78.2, "MA-11": 82.8, "MA-12": 83.7,
        }
        for rid, val in alph.items():
            obs.add("reg_alphabetisation", rid, 2024, val)

        # Repères nationaux HCP explicitement publiés dans les mêmes tableaux
        obs.add("nat_hcp_taux_urbanisation", "MA", 2024, 62.8)  # Tableau 1.4, page 28
        obs.add("nat_hcp_isf", "MA", 2024, 1.97)  # Tableau 1.18.a, ligne Total, page 35
        obs.add("nat_hcp_alphabetisation", "MA", 2024, 72.1)  # Figure 8, page 113
        total_t229 = next((r.allNumbers for r in page_rows(pdf.pages[97])
                           if r.isTotalLine and len(r.allNumbers) == 6), None)
        assert total_t229 is not None, "Total Tableau 2.29 introuvable"
        for year, a, c in zip((2020, 2023, 2024), total_t229[:3], total_t229[3:]):
            obs.add("nat_hcp_taux_activite", "MA", year, a)
            obs.add("nat_hcp_chomage", "MA", year, c)

        # Tableau 4.9 : médecins par région 2016 (total) et 2024 (total) -> 6 nombres
        med = layout_table_rows(pdf.pages[175], 6, "Tableau 4.9 médecins")
        for rid, nums in med.items():
            obs.add("reg_medecins", rid, 2016, nums[2], status="historical")
            obs.add("reg_medecins", rid, 2024, nums[5])
        total_med = next((r.allNumbers for r in page_rows(pdf.pages[175])
                          if r.isTotalLine and len(r.allNumbers) >= 6), None)
        assert total_med is not None
        obs.add("nat_hcp_medecins", "MA", 2016, total_med[2], status="historical")
        obs.add("nat_hcp_medecins", "MA", 2024, total_med[5])

        # Tableau 4.37 : retard de croissance 2018 (4 nombres : retard, insuffisance, émaciation, allaitement)
        nut = layout_table_rows(pdf.pages[193], 4, "Tableau 4.37 nutrition 2018")
        for rid, nums in nut.items():
            obs.add("reg_retard_croissance_2018", rid, 2018, nums[0], status="stale")
        total_nut = next((r.allNumbers for r in page_rows(pdf.pages[193])
                          if compact(r.text).startswith("national") and len(r.allNumbers) >= 4), None)
        assert total_nut is not None
        obs.add("nat_hcp_retard_croissance_2018", "MA", 2018, total_nut[0], status="stale")

    # Ratio habitants par médecin 2024 : calculé uniquement à partir de deux valeurs publiées
    pop = {r["geoId"]: r["value"] for r in obs.rows
           if r["indicatorId"] == "reg_population_legale" and r["year"] == 2024}
    med2024 = {r["geoId"]: r["value"] for r in obs.rows
               if r["indicatorId"] == "reg_medecins" and r["year"] == 2024}
    for rid in REGION_BY_ID:
        obs.add("reg_habitants_par_medecin", rid, 2024, round(pop[rid] / med2024[rid], 1))


# --------------------------------------------------------------------------- #
# 3. Comptes régionaux 2024 (HCP)
# --------------------------------------------------------------------------- #


def collect_comptes_regionaux(obs: Observations) -> None:
    path = RAW / "hcp_comptes_regionaux_2024.pdf"
    with pdfplumber.open(path) as pdf:
        growth: dict[str, list[float]] = {}
        gdp: dict[str, list[float]] = {}
        mode = None
        for row in page_rows(pdf.pages[11]):
            if "Croissance du Produit intérieur brut par région" in row.text:
                mode = "growth"
                continue
            if "Produit intérieur brut par région" in row.text and mode == "growth":
                mode = "gdp"
                continue
            if row.isIgnoredLine or "* Données semi-définitives" in row.text:
                continue
            if not row.regionId:
                continue
            nums = row.numsAfterAlias()
            if mode == "growth" and len(nums) >= 2:
                growth[row.regionId] = nums[:2]
            elif mode == "gdp" and len(nums) >= 6:
                gdp[row.regionId] = nums[:6]  # PIB 2023, 2024 ; structure 2023, 2024 ; PIB/tête 2023, 2024
        assert len(growth) == 12 and len(gdp) == 12
        for rid in REGION_BY_ID:
            g23, g24 = growth[rid]
            p23, p24, _s23, _s24, pp23, pp24 = gdp[rid]
            obs.add("reg_croissance_pib", rid, 2023, g23, status="provisional")
            obs.add("reg_croissance_pib", rid, 2024, g24, status="provisional")
            obs.add("reg_pib", rid, 2023, p23, status="provisional")
            obs.add("reg_pib", rid, 2024, p24, status="provisional")
            obs.add("reg_pib_par_habitant", rid, 2023, pp23, status="provisional")
            obs.add("reg_pib_par_habitant", rid, 2024, pp24, status="provisional")

        # Page 14 : structure sectorielle (8 nombres) puis DCFM par tête (6 nombres)
        structure: dict[str, list[float]] = {}
        dcfm: dict[str, list[float]] = {}
        mode = "structure"
        for row in page_rows(pdf.pages[13]):
            if "Dépenses de consommation finale des ménages par région" in row.text:
                mode = "dcfm"
                continue
            if row.isIgnoredLine or "* Données semi-définitives" in row.text:
                continue
            if not row.regionId:
                continue
            nums = row.numsAfterAlias()
            if mode == "structure" and len(nums) >= 8:
                structure[row.regionId] = nums[:8]
            elif mode == "dcfm" and len(nums) >= 6:
                dcfm[row.regionId] = nums[:6]
        assert len(structure) == 12 and len(dcfm) == 12
        for rid in REGION_BY_ID:
            s = structure[rid]
            obs.add("reg_part_primaire", rid, 2023, s[0], status="provisional")
            obs.add("reg_part_primaire", rid, 2024, s[1], status="provisional")
            obs.add("reg_part_secondaire", rid, 2023, s[2], status="provisional")
            obs.add("reg_part_secondaire", rid, 2024, s[3], status="provisional")
            obs.add("reg_part_tertiaire", rid, 2023, s[4], status="provisional")
            obs.add("reg_part_tertiaire", rid, 2024, s[5], status="provisional")
            d = dcfm[rid]
            obs.add("reg_dcfm_par_tete", rid, 2023, d[4], status="provisional")
            obs.add("reg_dcfm_par_tete", rid, 2024, d[5], status="provisional")

        # Repères nationaux publiés dans les totaux des tableaux
        total_growth = next((r.allNumbers for r in page_rows(pdf.pages[11])
                             if r.isTotalLine and len(r.allNumbers) >= 2), None)
        total_gdp = next((r.allNumbers for r in page_rows(pdf.pages[11])
                          if r.isTotalLine and len(r.allNumbers) >= 6), None)
        assert total_growth is not None and total_gdp is not None
        for year, g, p, pp in zip((2023, 2024), total_growth[:2], total_gdp[:2], total_gdp[4:6]):
            obs.add("nat_hcp_croissance_pib", "MA", year, g, status="provisional")
            obs.add("nat_hcp_pib", "MA", year, p, status="provisional")
            obs.add("nat_hcp_pib_par_habitant", "MA", year, pp, status="provisional")

    # Contrôle d'intégrité : somme des PIB régionaux 2024 + enclaves = total national publié
    total_pib_2024 = sum(r["value"] for r in obs.rows
                         if r["indicatorId"] == "reg_pib" and r["year"] == 2024)
    assert abs((total_pib_2024 + 1471) - 1614569) <= 2, f"Somme PIB incohérente : {total_pib_2024}"


# --------------------------------------------------------------------------- #
# 4. Le Maroc en chiffres 2025 (HCP / ministères)
# --------------------------------------------------------------------------- #


def collect_maroc_en_chiffres(obs: Observations) -> None:
    path = RAW / "hcp_maroc_en_chiffres_2025.pdf"
    with pdfplumber.open(path) as pdf:
        # Eau potable : pages PDF 71 et 72 (pages imprimées 69 et 70), colonnes Variation %, 2023, 2022
        water: dict[str, list[float]] = {}
        for pno in (70, 71):
            for row in page_rows(pdf.pages[pno]):
                if row.regionId and not row.isTotalLine and len(row.numsAfterAlias()) >= 3:
                    water[row.regionId] = row.numsAfterAlias()[:3]
        assert len(water) == 12, f"Eau potable : {len(water)} régions"
        assert abs(sum(v[1] for v in water.values()) - 1352853) < 2, "Somme eau potable 2023 incohérente"
        for rid, (_var, v2023, v2022) in water.items():
            obs.add("reg_eau_potable", rid, 2022, v2022, status="historical")
            obs.add("reg_eau_potable", rid, 2023, v2023)
        total_water = next((r.allNumbers for pno in (70, 71) for r in page_rows(pdf.pages[pno])
                            if r.isTotalLine and len(r.allNumbers) >= 3), None)
        assert total_water is not None
        obs.add("nat_hcp_eau_potable", "MA", 2022, total_water[2], status="historical")
        obs.add("nat_hcp_eau_potable", "MA", 2023, total_water[1])

        # Pêche : pages PDF 61 et 62 (imprimées 59 et 60), colonnes Variation %, 2024*, 2023R
        peche: dict[str, list[float]] = {}
        for pno in (60, 61):
            for row in page_rows(pdf.pages[pno]):
                if row.regionId and not row.isTotalLine and len(row.numsAfterAlias()) >= 3:
                    peche[row.regionId] = row.numsAfterAlias()[:3]
        assert len(peche) == 9, f"Pêche : {len(peche)} régions côtières attendues, obtenu {peche.keys()}"
        assert abs(sum(v[1] for v in peche.values()) - 1311086) < 2, "Somme débarquements 2024 incohérente"
        for rid, (_var, v2024, v2023) in peche.items():
            obs.add("reg_debarquements_peche", rid, 2023, v2023, status="historical")
            obs.add("reg_debarquements_peche", rid, 2024, v2024, status="provisional")
        total_peche = next((r.allNumbers for pno in (60, 61) for r in page_rows(pdf.pages[pno])
                            if r.isTotalLine and len(r.allNumbers) >= 3), None)
        assert total_peche is not None
        obs.add("nat_hcp_debarquements_peche", "MA", 2023, total_peche[2], status="historical")
        obs.add("nat_hcp_debarquements_peche", "MA", 2024, total_peche[1], status="provisional")

        # Capacité en lit : page PDF 102 (imprimée 100), colonnes Variation %, 2024*, 2023R
        lits = layout_table_rows(pdf.pages[101], 3, "Capacité en lit")
        assert abs(sum(v[1] for v in lits.values()) - 298400) < 2, "Somme capacité en lit 2024 incohérente"
        for rid, (_var, v2024, v2023) in lits.items():
            obs.add("reg_capacite_lits", rid, 2023, v2023, status="historical")
            obs.add("reg_capacite_lits", rid, 2024, v2024, status="provisional")
        total_lits = next((r.allNumbers for r in page_rows(pdf.pages[101])
                           if r.isTotalLine and len(r.allNumbers) >= 3), None)
        assert total_lits is not None
        obs.add("nat_hcp_capacite_lits", "MA", 2023, total_lits[2], status="historical")
        obs.add("nat_hcp_capacite_lits", "MA", 2024, total_lits[1], status="provisional")

        # Nuitées touristiques : page PDF 103 (imprimée 101), colonnes Variation %, 2024*, 2023*
        nuits = layout_table_rows(pdf.pages[102], 3, "Nuitées touristiques")
        assert abs(sum(v[1] for v in nuits.values()) - 28706) < 2, "Somme nuitées 2024 incohérente"
        for rid, (_var, v2024, v2023) in nuits.items():
            obs.add("reg_nuitees_touristiques", rid, 2023, v2023, status="provisional")
            obs.add("reg_nuitees_touristiques", rid, 2024, v2024, status="provisional")
        total_nuits = next((r.allNumbers for r in page_rows(pdf.pages[102])
                            if r.isTotalLine and len(r.allNumbers) >= 3), None)
        assert total_nuits is not None
        obs.add("nat_hcp_nuitees", "MA", 2023, total_nuits[2], status="provisional")
        obs.add("nat_hcp_nuitees", "MA", 2024, total_nuits[1], status="provisional")


# --------------------------------------------------------------------------- #
# 5. Banque mondiale — World Development Indicators (API officielle)
# --------------------------------------------------------------------------- #


def fetch_worldbank(code: str, refresh: bool) -> dict[str, Any]:
    WB_CACHE.mkdir(parents=True, exist_ok=True)
    cache_file = WB_CACHE / f"{code}.json"
    if cache_file.exists() and not refresh:
        return json.loads(cache_file.read_text(encoding="utf-8"))
    url = f"https://api.worldbank.org/v2/country/MAR/indicator/{code}?format=json&per_page=200&date=2000:2026"
    last_err: Exception | None = None
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "ObservatoireDonneesMaroc/1.0"})
            with urllib.request.urlopen(req, timeout=60) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            if not isinstance(data, list) or len(data) < 2 or data[1] is None:
                raise ValueError(f"Réponse API vide pour {code}")
            payload = {
                "code": code,
                "indicatorName": data[1][0]["indicator"]["value"],
                "lastUpdated": data[0].get("lastupdated"),
                "apiUrl": url,
                "series": [
                    {"year": int(r["date"]), "value": r["value"]}
                    for r in data[1]
                    if r["value"] is not None and r["date"].isdigit()
                ],
            }
            cache_file.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
            return payload
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"Échec collecte Banque mondiale {code}: {last_err}")


def collect_worldbank(obs: Observations, refresh: bool) -> dict[str, str]:
    meta: dict[str, str] = {}
    for ind in INDICATORS:
        code = ind.get("wbCode")
        if not code:
            continue
        payload = fetch_worldbank(code, refresh)
        for point in payload["series"]:
            obs.add(ind["id"], "MA", point["year"], point["value"])
        meta[code] = payload["lastUpdated"] or ""
        print(f"  Banque mondiale {code}: {len(payload['series'])} observations")
    return meta


# --------------------------------------------------------------------------- #
# Génération des fichiers de sortie
# --------------------------------------------------------------------------- #


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--refresh", action="store_true", help="Rafraîchir le cache Banque mondiale via l'API")
    args = parser.parse_args()

    PROCESSED.mkdir(parents=True, exist_ok=True)
    for name in RAW_FILES:
        f = RAW / name
        if not f.exists():
            raise FileNotFoundError(f"Fichier source absent : {f}. Télécharger depuis {RAW_FILES[name]['url']}")

    obs = Observations()
    print("Collecte RGPH 2024 (HCP)...")
    collect_rgph_excel(obs)
    print("Collecte Indicateurs sociaux 2026 (HCP)...")
    collect_indicateurs_sociaux(obs)
    print("Collecte Comptes régionaux 2024 (HCP)...")
    collect_comptes_regionaux(obs)
    print("Collecte Le Maroc en chiffres 2025 (HCP / ministères)...")
    collect_maroc_en_chiffres(obs)
    print("Collecte Banque mondiale (WDI API)...")
    wb_meta = collect_worldbank(obs, args.refresh)

    observations = obs.to_list()

    # Contrôles d'intégrité finaux
    source_ids = {s["id"] for s in SOURCES}
    ind_ids = {i["id"] for i in INDICATORS}
    for row in observations:
        assert row["sourceId"] in source_ids, row
        assert row["indicatorId"] in ind_ids, row
        assert isinstance(row["year"], int) and 1990 <= row["year"] <= 2030, row
        assert row["value"] == row["value"] and abs(row["value"]) < 1e15, row
        ind = next(i for i in INDICATORS if i["id"] == row["indicatorId"])
        assert row["scope"] == ind["scope"] and row["unit"] == ind["unit"], row

    manifest = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "files": {
            name: {
                **meta,
                "sha256": sha256(RAW / name),
                "bytes": (RAW / name).stat().st_size,
            }
            for name, meta in RAW_FILES.items()
        },
        "worldBankLastUpdated": wb_meta,
    }
    (RAW / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    (PROCESSED / "regions.json").write_text(json.dumps(REGIONS, ensure_ascii=False, indent=2), encoding="utf-8")
    (PROCESSED / "themes.json").write_text(json.dumps(THEMES, ensure_ascii=False, indent=2), encoding="utf-8")
    (PROCESSED / "sources.json").write_text(json.dumps(SOURCES, ensure_ascii=False, indent=2), encoding="utf-8")
    (PROCESSED / "indicators.json").write_text(json.dumps(INDICATORS, ensure_ascii=False, indent=2), encoding="utf-8")
    (PROCESSED / "observations.json").write_text(json.dumps(observations, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (PROCESSED / "meta.json").write_text(json.dumps({
        "generatedAt": manifest["generatedAt"],
        "observationCount": len(observations),
        "indicatorCount": len(INDICATORS),
        "regionCount": len(REGIONS),
        "sourceCount": len(SOURCES),
        "method": "Collecte depuis fichiers officiels vérifiés par somme de contrôle + API Banque mondiale. Aucune valeur manquante n'est estimée ni complétée.",
    }, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"\nOK : {len(observations)} observations, {len(INDICATORS)} indicateurs, {len(REGIONS)} régions, {len(SOURCES)} sources.")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # noqa: BLE001
        print(f"ERREUR : {exc}", file=sys.stderr)
        raise

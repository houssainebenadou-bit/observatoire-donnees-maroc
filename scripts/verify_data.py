#!/usr/bin/env python3
"""Contrôles automatiques d'intégrité des données de l'Observatoire des données du Maroc.

Vérifie :
  - correspondance des empreintes SHA-256 des fichiers originaux conservés ;
  - validité du schéma et des références (régions, thèmes, sources, indicateurs) ;
  - URL de sources https et domaines officiels attendus ;
  - unicité des observations (indicateur, territoire, année) ;
  - présence des 12 régions et cohérence des agrégats publiés ;
  - absence de substitution de données nationales vers le niveau régional.

Usage : python scripts/verify_data.py
"""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
PROCESSED = ROOT / "data" / "processed"

ALLOWED_HOSTS = {
    "hcp.ma",
    "www.hcp.ma",
    "tilesbis.rgphapps.ma",
    "data.worldbank.org",
    "api.worldbank.org",
    "github.com",
    "raw.githubusercontent.com",
}


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def load(name: str) -> any:
    return json.loads((PROCESSED / name).read_text(encoding="utf-8"))


def check(cond: bool, message: str, errors: list[str]) -> None:
    if not cond:
        errors.append(message)


def main() -> int:
    errors: list[str] = []
    regions = load("regions.json")
    themes = load("themes.json")
    sources = load("sources.json")
    indicators = load("indicators.json")
    observations = load("observations.json")
    meta = load("meta.json")
    manifest = json.loads((RAW / "manifest.json").read_text(encoding="utf-8"))

    region_ids = {r["id"] for r in regions}
    theme_ids = {t["id"] for t in themes}
    source_ids = {s["id"] for s in sources}
    indicator_ids = {i["id"] for i in indicators}

    # 1. Empreintes des fichiers sources
    for filename, info in manifest["files"].items():
        path = RAW / filename
        check(path.exists(), f"Fichier source absent : {filename}", errors)
        if path.exists():
            check(sha256(path) == info["sha256"], f"Empreinte SHA-256 différente pour {filename}", errors)
            check(path.stat().st_size == info["bytes"], f"Taille différente pour {filename}", errors)

    # 2. Structure du catalogue
    check(len(regions) == 12, f"Attendu 12 régions, obtenu {len(regions)}", errors)
    check(len(themes) == 9, f"Attendu 9 thèmes, obtenu {len(themes)}", errors)
    check(len(sources) >= 5, "Catalogue de sources trop court", errors)
    check(len({i["id"] for i in indicators}) == len(indicators), "Identifiants d'indicateurs dupliqués", errors)

    for ind in indicators:
        check(ind["theme"] in theme_ids, f"Thème inconnu pour {ind['id']}", errors)
        check(ind["sourceId"] in source_ids, f"Source inconnue pour {ind['id']}", errors)
        check(ind["scope"] in {"regional", "national"}, f"Périmètre invalide pour {ind['id']}", errors)
        check(bool(ind["label"]) and bool(ind["unit"]) and bool(ind["definition"]) and bool(ind["limitations"]),
              f"Métadonnées incomplètes pour {ind['id']}", errors)
        check(ind["sourceUrl"].startswith("https://"), f"URL de source non HTTPS pour {ind['id']}", errors)
        check(urlparse(ind["sourceUrl"]).netloc in ALLOWED_HOSTS,
              f"Domaine de source non autorisé pour {ind['id']} : {ind['sourceUrl']}", errors)

    for src in sources:
        check(src["url"].startswith("https://"), f"URL non HTTPS pour {src['id']}", errors)
        check(urlparse(src["url"]).netloc in ALLOWED_HOSTS, f"Domaine non autorisé pour {src['id']}", errors)
        check(urlparse(src["downloadUrl"]).netloc in ALLOWED_HOSTS, f"Domaine de téléchargement non autorisé pour {src['id']}", errors)
        check(bool(src["title"]) and bool(src["organization"]) and bool(src["reference"]),
              f"Métadonnées de source incomplètes pour {src['id']}", errors)

    # 3. Observations
    seen: set[tuple[str, str, int]] = set()
    regional_by_ind: dict[str, set[str]] = {}
    for row in observations:
        key = (row["indicatorId"], row["geoId"], row["year"])
        check(key not in seen, f"Observation dupliquée : {key}", errors)
        seen.add(key)
        check(row["indicatorId"] in indicator_ids, f"Indicateur inconnu : {key}", errors)
        check(row["sourceId"] in source_ids, f"Source inconnue : {key}", errors)
        check(row["geoId"] == "MA" or row["geoId"] in region_ids, f"Territoire inconnu : {key}", errors)
        check(isinstance(row["year"], int) and 1900 <= row["year"] <= 2100, f"Année invalide : {key}", errors)
        v = row["value"]
        check(isinstance(v, (int, float)) and not isinstance(v, bool) and v == v and abs(v) < 1e15,
              f"Valeur invalide : {key}", errors)
        ind = next(i for i in indicators if i["id"] == row["indicatorId"])
        check(row["unit"] == ind["unit"], f"Unité incohérente : {key}", errors)
        check(row["scope"] == ind["scope"], f"Périmètre incohérent : {key}", errors)
        check(row["sourceId"] == ind["sourceId"], f"Source incohérente : {key}", errors)
        if "sourceUrl" in row:
            check(row["sourceUrl"].startswith("https://"), f"URL d'observation non HTTPS : {key}", errors)
        if row["scope"] == "regional":
            regional_by_ind.setdefault(row["indicatorId"], set()).add(row["geoId"])

    # 4. Aucune substitution nationale -> régionale, couverture contrôlée
    for iid, geos in regional_by_ind.items():
        check(geos <= region_ids, f"Territoire non régional dans une observation régionale : {iid}", errors)
        check(len(geos) in {9, 12}, f"Couverture régionale inattendue pour {iid} : {len(geos)}/12", errors)

    # 5. Contrôles d'agrégats issus des publications officielles
    def obs_val(iid: str, geo: str, year: int) -> float:
        return next(r["value"] for r in observations if r["indicatorId"] == iid and r["geoId"] == geo and r["year"] == year)

    pop_sum = sum(obs_val("reg_population_legale", rid, 2024) for rid in region_ids)
    check(abs(pop_sum - 36828330) < 1, f"Somme population régionale 2024 inattendue : {pop_sum}", errors)
    check(obs_val("nat_hcp_population", "MA", 2024) == 36828330, "Population nationale HCP incorrecte", errors)
    check(abs((sum(obs_val("reg_pib", rid, 2024) for rid in region_ids) + 1471) - 1614569) <= 2,
          "Somme PIB régional 2024 + enclaves incohérente", errors)
    check(abs(sum(obs_val("reg_nuitees_touristiques", rid, 2024) for rid in region_ids) - 28706) <= 2,
          "Somme nuitées touristiques 2024 incohérente", errors)
    check(abs(sum(obs_val("reg_eau_potable", rid, 2023) for rid in region_ids) - 1352853) <= 2,
          "Somme eau potable 2023 incohérente", errors)
    peche_geos = {r["geoId"] for r in observations
                  if r["indicatorId"] == "reg_debarquements_peche" and r["year"] == 2024}
    check(peche_geos == region_ids - {"MA-03", "MA-05", "MA-08"},
          "Les régions sans façade maritime ne doivent pas avoir de débarquements", errors)
    check(abs(sum(obs_val("reg_debarquements_peche", rid, 2024) for rid in peche_geos) - 1311086) <= 2,
          "Somme débarquements pêche 2024 incohérente", errors)
    check(obs_val("nat_hcp_croissance_pib", "MA", 2024) == 4.4, "Croissance PIB national 2024 incorrecte", errors)
    check(obs_val("nat_hcp_chomage", "MA", 2024) == 13.3, "Chômage national HCP 2024 incorrect", errors)

    # 6. Métadonnées de génération
    check(meta["observationCount"] == len(observations), "Nombre d'observations divergents dans meta.json", errors)
    check(meta["indicatorCount"] == len(indicators), "Nombre d'indicateurs divergents dans meta.json", errors)
    check(meta["regionCount"] == len(regions), "Nombre de régions divergents dans meta.json", errors)

    if errors:
        print(f"ÉCHEC : {len(errors)} erreur(s) :")
        for e in errors[:40]:
            print(f"  - {e}")
        return 1
    print(f"OK : {len(observations)} observations, {len(indicators)} indicateurs, {len(regions)} régions, {len(sources)} sources — intégrité validée.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

import { dataset, formatDate } from '../lib/data'

export function SourcesView() {
  return (
    <div>
      <div className="container page-intro">
        <div className="section-kicker">Transparence</div>
        <h1>Sources et méthode</h1>
        <p>
          Cet observatoire repose exclusivement sur des publications publiques officielles. Cette page
          documente l'origine exacte de chaque statistique, la chaîne de traitement reproductible et les
          limites qui interdisent certaines conclusions.
        </p>
      </div>

      <div className="container" style={{ paddingBottom: 48 }}>
        <div className="card card-pad" style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <div>
              <h2 style={{ fontSize: '1.2rem' }}>État du jeu de données</h2>
              <p className="card-desc" style={{ marginTop: 6 }}>
                Dernière génération : <span className="num">{formatDate(dataset.meta.generatedAt)}</span> (UTC)
              </p>
            </div>
            <div className="chip-row">
              <span className="badge badge-regional num">{dataset.meta.regionCount} régions</span>
              <span className="badge badge-national num">{dataset.meta.indicatorCount} indicateurs</span>
              <span className="badge badge-derived num">{dataset.meta.observationCount} observations</span>
              <span className="badge badge-missing num">{dataset.meta.sourceCount} sources</span>
            </div>
          </div>
          <p className="card-desc" style={{ marginTop: 12 }}>{dataset.meta.method}</p>
        </div>

        <section aria-labelledby="sources-list" style={{ marginBottom: 36 }}>
          <div className="section-head">
            <div>
              <div className="section-kicker">Origine</div>
              <h2 className="section-title" id="sources-list">Sources réellement utilisées</h2>
            </div>
          </div>
          <div className="grid-2">
            {dataset.sources.map((s) => (
              <article className="card source-card" key={s.id}>
                <h3>{s.title}</h3>
                <p className="card-desc" style={{ marginTop: 6 }}>{s.organization} · {s.scope}</p>
                <dl>
                  <dt>Organisme</dt>
                  <dd>{s.organization}</dd>
                  <dt>Périmètre</dt>
                  <dd>{s.scope}</dd>
                  <dt>Référence</dt>
                  <dd>{s.reference}</dd>
                  <dt>Fichier conservé</dt>
                  <dd className="num">{s.file}</dd>
                  <dt>Licence / statut</dt>
                  <dd>{s.license}</dd>
                  <dt>Remarque</dt>
                  <dd>{s.note}</dd>
                </dl>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
                  <a className="btn btn-subtle btn-sm" href={s.url} target="_blank" rel="noopener noreferrer">
                    Page / API source ↗
                  </a>
                  <a className="btn btn-outline btn-sm" href={s.downloadUrl} target="_blank" rel="noopener noreferrer">
                    Fichier source ↗
                  </a>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="section-alt" style={{ padding: 32, borderRadius: 'var(--radius)', marginBottom: 36 }} aria-labelledby="method-title">
          <div className="section-kicker">Reproductibilité</div>
          <h2 className="section-title" id="method-title">Collecte, nettoyage et mise à jour</h2>
          <div className="method-steps" style={{ marginTop: 22 }}>
            <div className="card method-step">
              <h3 className="card-title">1. Collecte vérifiée</h3>
              <p className="card-desc" style={{ marginTop: 8 }}>
                Les fichiers officiels (Excel HCP, annuaires PDF HCP, géométries RGPH 2024) sont conservés dans
                <code> data/raw/</code> avec leur URL d'origine et leur empreinte SHA-256 dans
                <code> data/raw/manifest.json</code>. Les séries de la Banque mondiale sont mises en cache au
                format JSON dans <code>data/raw/worldbank/</code> via l'API officielle v2.
              </p>
            </div>
            <div className="card method-step">
              <h3 className="card-title">2. Extraction et contrôles</h3>
              <p className="card-desc" style={{ marginTop: 8 }}>
                <code>scripts/collect_data.py</code> lit les tableaux par positionnement typographique
                (pdfplumber) et les lignes nominatives (openpyxl). Chaque extraction est contrôlée par somme
                de comparaison avec le total publié (PIB, eau potable, pêche, tourisme) et par vérification de
                la présence des 12 régions. Les libellés de régions sont normalisés vers les codes officiels
                MA-01 à MA-12.
              </p>
            </div>
            <div className="card method-step">
              <h3 className="card-title">3. Structuration et mise à jour</h3>
              <p className="card-desc" style={{ marginTop: 8 }}>
                La sortie est un jeu de fichiers JSON séparant régions, thèmes, sources, catalogue
                d'indicateurs et observations. Pour mettre à jour : remplacer les fichiers dans
                <code> data/raw/</code> puis lancer <code>npm run data:refresh</code> et
                <code> npm run check</code>. Le build échoue si une contrôle d'intégrité échoue.
              </p>
            </div>
          </div>
          <div className="notice notice-info" style={{ marginTop: 20 }}>
            <strong>Commandes de reproduction :</strong>{' '}
            <code>pip install -r scripts/requirements.txt</code>, puis{' '}
            <code>python scripts/collect_data.py --refresh</code>, puis{' '}
            <code>python scripts/verify_data.py</code> et <code>npm test</code>.
          </div>
        </section>

        <section aria-labelledby="limits-title" style={{ marginBottom: 36 }}>
          <div className="section-kicker">Interprétation</div>
          <h2 className="section-title" id="limits-title" style={{ marginBottom: 18 }}>
            Ce que ces données ne permettent pas de conclure
          </h2>
          <div className="grid-2">
            <div className="card card-pad">
              <h3 className="card-title">Emploi des trois régions du sud</h3>
              <p className="card-desc" style={{ marginTop: 8 }}>
                Le HCP publie les taux d'activité et de chômage de Guelmim-Oued Noun, Laâyoune-Sakia El Hamra
                et Dakhla-Oued Ed-Dahab uniquement en agrégat « Régions du Sud ». Aucune valeur individuelle
                n'est donc affichée pour ces trois régions ; l'agrégat n'est pas réparti artificiellement.
              </p>
            </div>
            <div className="card card-pad">
              <h3 className="card-title">Pas de statistique climatique régionale vérifiée</h3>
              <p className="card-desc" style={{ marginTop: 8 }}>
                Les données pluviométriques publiées par le HCP sont stationnaires et non agrégées par région ;
                les indicateurs climatiques de la Banque mondiale sont nationaux. Aucune carte climatique
                régionale n'est donc produite afin d'éviter toute extrapolation non documentée.
              </p>
            </div>
            <div className="card card-pad">
              <h3 className="card-title">Données anciennes signalées</h3>
              <p className="card-desc" style={{ marginTop: 8 }}>
                Le retard de croissance des enfants de moins de 5 ans provient de l'ENPS 2018 (8 ans d'écart)
                et la production d'eau potable de l'ONEE s'arrête à 2023. Ces valeurs sont marquées
                « Donnée ancienne » et ne décrivent pas la situation actuelle.
              </p>
            </div>
            <div className="card card-pad">
              <h3 className="card-title">Résultats 2024 semi-définitifs et périmètres</h3>
              <p className="card-desc" style={{ marginTop: 8 }}>
                Les comptes régionaux 2024 sont publiés comme semi-définitifs par le HCP ; les enclaves
                territoriales ne sont pas rattachées aux régions. Les nuitées et capacités touristiques
                couvrent uniquement les établissements classés. Les séries Banque mondiale (chômage OIT,
                participation, scolarisation) sont des estimations modélisées, non comparables telles quelles
                aux enquêtes régionales du HCP.
              </p>
            </div>
          </div>
        </section>

        <section aria-labelledby="geo-title">
          <div className="section-kicker">Géographie</div>
          <h2 className="section-title" id="geo-title" style={{ marginBottom: 14 }}>Fond de carte</h2>
          <div className="card card-pad">
            <p style={{ fontSize: 14 }}>
              Les contours des 12 régions proviennent des tuiles vectorielles officielles du RGPH 2024 du HCP
              (<a href="https://tilesbis.rgphapps.ma/data/n2024r.json" target="_blank" rel="noopener noreferrer">tilesbis.rgphapps.ma/data/n2024r.json</a>),
              redistribuées au format GeoJSON par le dépôt public{' '}
              <a href="https://github.com/i-emek/Morocco-Geospatial-Visualisations" target="_blank" rel="noopener noreferrer">
                i-emek/Morocco-Geospatial-Visualisations
              </a>. Le fichier est conservé dans <code>data/raw/hcp_rgph2024_regions.geojson</code> et servi
              depuis <code>public/regions-2024.geojson</code>. Aucune statistique n'est dérivée de ce fichier.
            </p>
          </div>
        </section>
      </div>
    </div>
  )
}

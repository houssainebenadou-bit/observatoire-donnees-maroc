import type { Geometry } from 'geojson'

export type ThemeId =
  | 'population'
  | 'emploi'
  | 'education'
  | 'sante'
  | 'climat'
  | 'eau'
  | 'agriculture'
  | 'tourisme'
  | 'economie'

export type Scope = 'regional' | 'national'
export type ObservationStatus = 'provisional' | 'stale' | 'historical'

export interface Region {
  id: string
  code: number
  name: string
  shortName: string
}

export interface Theme {
  id: ThemeId
  label: string
}

export interface Source {
  id: string
  title: string
  organization: string
  url: string
  downloadUrl: string
  file: string
  reference: string
  scope: string
  license: string
  note: string
}

export interface Indicator {
  id: string
  label: string
  theme: ThemeId
  unit: string
  scope: Scope
  sourceId: string
  sourceUrl: string
  sourceDetail: string
  definition: string
  limitations: string
  obsoleteAfter: number | null
  provisional: boolean
  derived: boolean
  wbCode: string | null
  decimalsRecommended: number
}

export interface Observation {
  indicatorId: string
  geoId: string
  year: number
  value: number
  unit: string
  scope: Scope
  sourceId: string
  status?: ObservationStatus
  sourceUrl?: string
  sourceDetail?: string
}

export interface DatasetMeta {
  generatedAt: string
  observationCount: number
  indicatorCount: number
  regionCount: number
  sourceCount: number
  method: string
}

export interface Dataset {
  regions: Region[]
  themes: Theme[]
  sources: Source[]
  indicators: Indicator[]
  observations: Observation[]
  meta: DatasetMeta
}

export interface GeoFeature {
  type: 'Feature'
  properties: { code: string; name_fr: string; name_ar: string }
  geometry: Geometry
}

export interface GeoFeatureCollection {
  type: 'FeatureCollection'
  source?: string
  features: GeoFeature[]
}

export type PageId = 'accueil' | 'carte' | 'tableau-de-bord' | 'comparaison' | 'indicateurs' | 'sources'

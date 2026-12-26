import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatNumber } from '../lib/data'
import type { Indicator, Observation, Region } from '../types'

const PALETTE = ['#1f6f78', '#c45d3e', '#1b466c', '#d4a45a', '#4f7d6b']

const TOOLTIP_STYLE = {
  backgroundColor: '#071726',
  border: '1px solid #2c4a66',
  borderRadius: 8,
  color: '#ffffff',
  fontSize: 12,
}

function shortLabel(name: string): string {
  return name
    .replace('Tanger-Tétouan-Al Hoceima', 'Tanger-T.-A.H.')
    .replace('Laâyoune-Sakia El Hamra', 'Laâyoune-Sakia')
    .replace('Dakhla-Oued Ed-Dahab', 'Dakhla-Oued Ed-D.')
    .replace('Béni Mellal-Khénifra', 'Béni Mellal-Kh.')
    .replace('Rabat-Salé-Kénitra', 'Rabat-Salé-K.')
    .replace('Casablanca-Settat', 'Casablanca-S.')
    .replace('Guelmim-Oued Noun', 'Guelmim-O. N.')
    .replace('Drâa-Tafilalet', 'Drâa-Tafilalet')
}

export function RankingChart({
  rows,
  indicator,
  selectedRegionId,
}: {
  rows: { region: Region; obs?: Observation }[]
  indicator: Indicator
  selectedRegionId?: string | null
}) {
  const data = rows
    .filter((r) => r.obs)
    .map((r) => ({ name: shortLabel(r.region.shortName), fullName: r.region.name, value: r.obs!.value, id: r.region.id }))
    .sort((a, b) => b.value - a.value)

  if (data.length === 0) {
    return <div className="chart-empty">Aucune valeur régionale disponible pour cette année et cet indicateur.</div>
  }
  return (
    <div className="chart-box" role="img" aria-label={`Classement des régions pour ${indicator.label}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 6, right: 24, left: 8, bottom: 6 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e4e0d7" horizontal={false} />
          <XAxis type="number" tick={{ fontSize: 11, fill: '#4e6073' }} tickFormatter={(v: number) => formatNumber(v, 0)} />
          <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 11, fill: '#142436' }} />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            formatter={(v: number) => [`${formatNumber(v, indicator.decimalsRecommended)} ${indicator.unit}`, indicator.label]}
            labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName ?? ''}
          />
          <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={24} isAnimationActive={false}>
            {data.map((entry) => (
              <Cell
                key={entry.id}
                fill={entry.id === selectedRegionId ? '#c45d3e' : '#1f6f78'}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function EvolutionChart({
  series,
  indicator,
  label,
}: {
  series: Observation[]
  indicator: Indicator
  label: string
}) {
  if (series.length < 2) {
    return (
      <div className="chart-empty">
        Une seule année disponible pour « {label} » : aucune courbe d'évolution ne peut être tracée sans estimer de données.
      </div>
    )
  }
  const data = series.map((o) => ({ year: o.year, value: o.value }))
  return (
    <div className="chart-box-sm" role="img" aria-label={`Évolution de ${indicator.label} pour ${label}`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 22, left: 6, bottom: 6 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e4e0d7" />
          <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#4e6073' }} />
          <YAxis tick={{ fontSize: 11, fill: '#4e6073' }} tickFormatter={(v: number) => formatNumber(v, 0)} width={56} />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            formatter={(v: number) => [`${formatNumber(v, indicator.decimalsRecommended)} ${indicator.unit}`, indicator.label]}
          />
          <Line
            type="monotone"
            dataKey="value"
            stroke="#1f6f78"
            strokeWidth={2.5}
            dot={{ r: 3.5, fill: '#c45d3e', strokeWidth: 0 }}
            activeDot={{ r: 6 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

export function ComparisonChart({
  indicator,
  year,
  regionA,
  regionB,
  a,
  b,
}: {
  indicator: Indicator
  year: number
  regionA: Region
  regionB: Region
  a?: Observation | null
  b?: Observation | null
}) {
  const data = [
    { name: shortLabel(regionA.shortName), fullName: regionA.name, valeur: a?.value ?? null },
    { name: shortLabel(regionB.shortName), fullName: regionB.name, valeur: b?.value ?? null },
  ]
  if (!a && !b) {
    return <div className="chart-empty">Donnée non disponible pour les deux régions en {year}.</div>
  }
  return (
    <div className="chart-box-sm" role="img" aria-label={`Comparaison de ${indicator.label} entre ${regionA.name} et ${regionB.name}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 20, left: 6, bottom: 6 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e4e0d7" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#142436' }} />
          <YAxis tick={{ fontSize: 11, fill: '#4e6073' }} tickFormatter={(v: number) => formatNumber(v, 0)} width={56} />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            formatter={(v: number) => [`${formatNumber(v, indicator.decimalsRecommended)} ${indicator.unit}`, indicator.label]}
            labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName ?? ''}
          />
          <Legend formatter={(v) => v === 'valeur' ? indicator.label : v} />
          <Bar dataKey="valeur" radius={[5, 5, 0, 0]} maxBarSize={90} isAnimationActive={false}>
            <Cell fill={PALETTE[0]} />
            <Cell fill={PALETTE[1]} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function MultiSeriesChart({
  indicator,
  seriesA,
  seriesB,
  labelA,
  labelB,
}: {
  indicator: Indicator
  seriesA: Observation[]
  seriesB: Observation[]
  labelA: string
  labelB: string
}) {
  const years = [...new Set([...seriesA, ...seriesB].map((o) => o.year))].sort((a, b) => a - b)
  const mapA = new Map(seriesA.map((o) => [o.year, o.value]))
  const mapB = new Map(seriesB.map((o) => [o.year, o.value]))
  const data = years.map((year) => ({ year, a: mapA.get(year) ?? null, b: mapB.get(year) ?? null }))
  if (years.length < 2) {
    return <div className="chart-empty">Au moins deux années sont nécessaires pour tracer une évolution comparée.</div>
  }
  return (
    <div className="chart-box-sm" role="img" aria-label={`Évolution comparée de ${indicator.label}`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 22, left: 6, bottom: 6 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e4e0d7" />
          <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#4e6073' }} />
          <YAxis tick={{ fontSize: 11, fill: '#4e6073' }} tickFormatter={(v: number) => formatNumber(v, 0)} width={56} />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            formatter={(v: number, name: string) => [`${formatNumber(v, indicator.decimalsRecommended)} ${indicator.unit}`, name === 'a' ? labelA : labelB]}
          />
          <Legend formatter={(v: string) => (v === 'a' ? labelA : labelB)} />
          <Line type="monotone" dataKey="a" stroke={PALETTE[0]} strokeWidth={2.5} dot={{ r: 3 }} connectNulls={false} isAnimationActive={false} />
          <Line type="monotone" dataKey="b" stroke={PALETTE[1]} strokeWidth={2.5} dot={{ r: 3 }} connectNulls={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

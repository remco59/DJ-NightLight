<script setup lang="ts">
import type { RevenueMonth } from '~~/shared/dashboard'

// Booked revenue per month as one violet line with a soft area under it. The plot is an SVG
// stretched to the box (lines keep a 2px stroke), while labels, markers and the tooltip are HTML
// placed in percentages, so text never distorts. Hover or arrow keys show one month's value.
const props = defineProps<{ months: RevenueMonth[] }>()

const euro = (cents: number) => new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(cents / 100)

function parts(key: string) {
  const [year, month] = key.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(year, month - 1, 1))
}
const monthShort = (key: string) => parts(key).toLocaleDateString('nl-NL', { month: 'short', timeZone: 'UTC' }).replace('.', '')
const monthLong = (key: string) => parts(key).toLocaleDateString('nl-NL', { month: 'long', year: 'numeric', timeZone: 'UTC' })

// A round top value and four even steps under it (€ 0, 500, 1.000 …).
const ticks = computed(() => {
  const max = Math.max(...props.months.map(month => month.cents), 0)
  if (max <= 0) return [0, 25_000, 50_000, 75_000, 100_000]
  const rough = max / 4
  const magnitude = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map(factor => factor * magnitude).find(value => value >= rough) ?? 10 * magnitude
  return Array.from({ length: 5 }, (_, index) => index * step)
})
const top = computed(() => ticks.value[ticks.value.length - 1] || 1)

// Points in a 0–100 box; a little inset on both sides so the end markers are not clipped.
const INSET = 3
const points = computed(() => {
  const count = props.months.length
  return props.months.map((month, index) => ({
    month,
    x: count <= 1 ? 50 : INSET + (index / (count - 1)) * (100 - INSET * 2),
    y: 100 - (month.cents / top.value) * 100,
  }))
})

// Monotone cubic curve (Fritsch–Carlson), so the line is smooth but never overshoots below € 0
// or above a peak between two months.
const linePath = computed(() => {
  const pts = points.value
  if (!pts.length) return ''
  if (pts.length === 1) return `M ${pts[0]!.x} ${pts[0]!.y}`
  const n = pts.length
  const dx = pts.slice(1).map((p, i) => p.x - pts[i]!.x)
  const slope = pts.slice(1).map((p, i) => (p.y - pts[i]!.y) / dx[i]!)
  const tangent = pts.map((_, i) => {
    if (i === 0) return slope[0]!
    if (i === n - 1) return slope[n - 2]!
    const a = slope[i - 1]!
    const b = slope[i]!
    return a * b <= 0 ? 0 : (3 * (dx[i - 1]! + dx[i]!)) / ((2 * dx[i]! + dx[i - 1]!) / a + (dx[i]! + 2 * dx[i - 1]!) / b)
  })
  let path = `M ${pts[0]!.x} ${pts[0]!.y}`
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i]! / 3
    path += ` C ${pts[i]!.x + h} ${pts[i]!.y + tangent[i]! * h}, ${pts[i + 1]!.x - h} ${pts[i + 1]!.y - tangent[i + 1]! * h}, ${pts[i + 1]!.x} ${pts[i + 1]!.y}`
  }
  return path
})
const areaPath = computed(() => {
  const pts = points.value
  if (pts.length < 2) return ''
  return `${linePath.value} L ${pts[pts.length - 1]!.x} 100 L ${pts[0]!.x} 100 Z`
})

const active = ref<number | null>(null)
const plot = ref<HTMLElement | null>(null)
function onPointerMove(event: PointerEvent) {
  const box = plot.value?.getBoundingClientRect()
  if (!box || !points.value.length) return
  const x = ((event.clientX - box.left) / box.width) * 100
  let nearest = 0
  points.value.forEach((point, index) => {
    if (Math.abs(point.x - x) < Math.abs(points.value[nearest]!.x - x)) nearest = index
  })
  active.value = nearest
}
function onKeydown(event: KeyboardEvent) {
  const last = points.value.length - 1
  if (event.key === 'ArrowRight') active.value = active.value === null ? 0 : Math.min(last, active.value + 1)
  else if (event.key === 'ArrowLeft') active.value = active.value === null ? last : Math.max(0, active.value - 1)
  else if (event.key === 'Home') active.value = 0
  else if (event.key === 'End') active.value = last
  else if (event.key === 'Escape') active.value = null
  else return
  event.preventDefault()
}
const activePoint = computed(() => active.value === null ? null : points.value[active.value] ?? null)
const gradientId = useId()
</script>

<template>
  <div class="line-chart">
    <div class="y-axis" aria-hidden="true">
      <span v-for="tick in [...ticks].reverse()" :key="tick">{{ euro(tick) }}</span>
    </div>

    <div
      ref="plot"
      class="plot"
      tabindex="0"
      role="img"
      :aria-label="`Omzet per maand, ${monthLong(months[0]?.key ?? '')} tot ${monthLong(months[months.length - 1]?.key ?? '')}. Gebruik de pijltjestoetsen om per maand te lezen.`"
      @pointermove="onPointerMove"
      @pointerleave="active = null"
      @blur="active = null"
      @keydown="onKeydown"
    >
      <span v-for="tick in ticks" :key="tick" class="grid-line" :style="{ bottom: `${(tick / top) * 100}%` }" aria-hidden="true" />

      <svg class="curve" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient :id="gradientId" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#9d5cff" stop-opacity=".42" />
            <stop offset="100%" stop-color="#9d5cff" stop-opacity="0" />
          </linearGradient>
        </defs>
        <path v-if="areaPath" :d="areaPath" :fill="`url(#${gradientId})`" />
        <path :d="linePath" class="line" />
      </svg>

      <span v-if="activePoint" class="crosshair" :style="{ left: `${activePoint.x}%` }" aria-hidden="true" />
      <span
        v-for="(point, index) in points"
        :key="point.month.key"
        class="marker"
        :class="{ active: index === active, current: point.month.current, future: point.month.future }"
        :style="{ left: `${point.x}%`, top: `${point.y}%` }"
        aria-hidden="true"
      />

      <div
        v-if="activePoint"
        class="tooltip"
        :class="{ flip: activePoint.x > 70, low: activePoint.y < 30 }"
        :style="{ left: `${activePoint.x}%`, top: `${activePoint.y}%` }"
        role="status"
      >
        <span>{{ monthLong(activePoint.month.key) }}</span>
        <strong>{{ euro(activePoint.month.cents) }}</strong>
        <small v-if="activePoint.month.future">al geboekt</small>
        <small v-else-if="activePoint.month.current">deze maand</small>
      </div>
    </div>

    <div class="x-axis" aria-hidden="true">
      <span
        v-for="(point, index) in points"
        :key="point.month.key"
        :class="{ current: point.month.current, minor: points.length > 7 && (points.length - 1 - index) % 2 === 1 }"
        :style="{ left: `${point.x}%` }"
      >{{ monthShort(point.month.key) }}</span>
    </div>

    <table class="sr-only">
      <caption>Geboekte omzet per maand</caption>
      <thead><tr><th scope="col">Maand</th><th scope="col">Omzet</th></tr></thead>
      <tbody>
        <tr v-for="month in months" :key="month.key">
          <th scope="row">{{ monthLong(month.key) }}{{ month.future ? ' (al geboekt)' : '' }}</th>
          <td>{{ euro(month.cents) }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.line-chart { container-type: inline-size; display: grid; grid-template-columns: auto minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; column-gap: .9rem; row-gap: .7rem; height: 100%; min-height: 13rem; }
.y-axis { display: flex; flex-direction: column; justify-content: space-between; margin-block: -.45rem; color: #a49dae; font-size: .74rem; font-variant-numeric: tabular-nums; text-align: right; white-space: nowrap; }
.plot { position: relative; min-height: 0; border-radius: .4rem; cursor: crosshair; touch-action: pan-y; }
.plot:focus-visible { outline: 2px solid var(--electric-accent); outline-offset: 6px; }
.grid-line { position: absolute; left: 0; right: 0; height: 0; border-top: 1px solid rgba(255, 255, 255, .06); pointer-events: none; }
.grid-line:first-of-type { border-top-color: rgba(255, 255, 255, .12); }
.curve { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.line { fill: none; stroke: #a66cff; stroke-width: 2.25; stroke-linecap: round; stroke-linejoin: round; vector-effect: non-scaling-stroke; filter: drop-shadow(0 0 6px rgba(157, 92, 255, .55)); }
.crosshair { position: absolute; top: 0; bottom: 0; width: 0; border-left: 1px dashed rgba(234, 220, 255, .35); pointer-events: none; }
.marker { position: absolute; width: .6rem; height: .6rem; border-radius: 999px; background: #b57bff; box-shadow: 0 0 0 2px #120f18, 0 0 .55rem rgba(181, 123, 255, .8); transform: translate(-50%, -50%); pointer-events: none; transition: width .12s ease, height .12s ease; }
.marker.future { background: #120f18; box-shadow: inset 0 0 0 2px #b57bff, 0 0 0 2px #120f18; }
.marker.active { width: .85rem; height: .85rem; background: #eadcff; }
.tooltip { position: absolute; z-index: 2; display: grid; gap: .1rem; min-width: 8.5rem; padding: .55rem .75rem; border: 1px solid rgba(255, 255, 255, .1); border-radius: .75rem; background: rgba(22, 18, 29, .94); box-shadow: 0 .75rem 2rem rgba(0, 0, 0, .5); transform: translate(-50%, calc(-100% - .85rem)); pointer-events: none; -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); }
.tooltip.low { transform: translate(-50%, .85rem); }
.tooltip.flip { transform: translate(calc(-100% + 1rem), calc(-100% - .85rem)); }
.tooltip.flip.low { transform: translate(calc(-100% + 1rem), .85rem); }
.tooltip span { color: var(--text-muted); font-size: .74rem; text-transform: capitalize; }
.tooltip strong { font-size: 1rem; font-variant-numeric: tabular-nums; }
.tooltip small { color: #c9a8ff; font-size: .7rem; font-weight: 700; }
.x-axis { position: relative; grid-column: 2; height: 1.1rem; color: #a49dae; font-size: .76rem; }
.x-axis span { position: absolute; top: 0; transform: translateX(-50%); white-space: nowrap; }
.x-axis span.current { color: #eadcff; font-weight: 700; }
/* With twelve months on a narrow card every other label goes, counted back from the newest. */
@container (max-width: 34rem) { .x-axis span.minor { display: none; } }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
@media (max-width: 520px) {
  .line-chart { column-gap: .5rem; min-height: 11rem; }
  .y-axis, .x-axis { font-size: .68rem; }
}
</style>

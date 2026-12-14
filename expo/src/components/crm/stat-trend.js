import { useId } from 'react'
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg'

/** Зелёный график под числом — как `StatTrend` сайта (oklch(from var(--success) 0.62 0.15 h)). */
export const TREND_COLOR = '#3e9a63'

export function StatTrend({ values, value, height = 56 }) {
  const id = useId().replace(/:/g, '')
  const points = values?.length > 1 && values.at(-1) === value ? (values[0] === 0 ? values : [0, ...values]) : [0, value]
  const step = 160 / (points.length - 1)
  const y = (n) => 48 - Math.min(n / value, 1) * 43
  let line = `M0 ${y(points[0])}`
  for (let i = 1; i < points.length; i++) {
    const mid = (i - 0.5) * step
    line += ` C${mid} ${y(points[i - 1])} ${mid} ${y(points[i])} ${i * step} ${y(points[i])}`
  }
  return (
    <Svg width="100%" height={height} viewBox="0 0 160 64" preserveAspectRatio="none" accessibilityLabel={`За весь период: ${points[0]} → ${value}`}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={TREND_COLOR} stopOpacity={0.3} />
          <Stop offset="1" stopColor={TREND_COLOR} stopOpacity={0.03} />
        </LinearGradient>
      </Defs>
      <Path d={`${line} L160 64 L0 64 Z`} fill={`url(#${id})`} />
      <Path d={line} fill="none" stroke={TREND_COLOR} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </Svg>
  )
}

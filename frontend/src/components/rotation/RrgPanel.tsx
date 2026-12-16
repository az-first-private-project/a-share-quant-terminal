/**
 * 05 风格轮动 RRG（P1）
 * =====================
 * 6 个风格/宽基指数相对沪深300 的 RS-Ratio / RS-Momentum 四象限。
 * 后端固定 RRG_VERSION=1；前端只渲染点位与尾巴，不自行推算。
 *
 * 交互参考：RabeeHanna/vue-relative-rotation-chart（MIT）的四象限/尾巴设计；
 * 本项目用 Recharts 独立实现，未复制其源码。
 */
import { useMemo } from 'react'
import {
  CartesianGrid,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { EmptyState, ErrorState, SkeletonChart } from '../StateViews'
import type { RrgPoint, RrgQuadrant, RrgResponse } from '../../types/rotation'

const QUADRANT_LABELS: Record<RrgQuadrant, string> = {
  leading: 'Leading 领先',
  weakening: 'Weakening 走弱',
  lagging: 'Lagging 落后',
  improving: 'Improving 改善',
}

const QUADRANT_STYLES: Record<RrgQuadrant, string> = {
  leading: 'border-chart-3/40 text-chart-3',
  weakening: 'border-warning/40 text-warning',
  lagging: 'border-chart-4/40 text-chart-4',
  improving: 'border-chart-1/40 text-chart-1',
}

const SERIES_COLORS: Record<string, string> = {
  sz399673: 'var(--color-brass)',
  H30269: 'var(--color-chart-1)',
  sz399006: 'var(--color-up)',
  sh000922: 'var(--color-chart-3)',
  sh000905: 'var(--color-chart-4)',
  sh000688: 'var(--color-chart-5)',
}

const QUADRANT_FILLS: Record<RrgQuadrant, string> = {
  leading: 'var(--color-chart-3)',
  weakening: 'var(--color-warning)',
  lagging: 'var(--color-chart-4)',
  improving: 'var(--color-chart-1)',
}

type TrailPoint = RrgPoint & {
  name: string
  code: string
  color: string
  isLatest: boolean
  opacity: number
  excess: number | null
}

function seriesColor(code: string): string {
  return SERIES_COLORS[code] ?? 'var(--color-chart-1)'
}

function fmtSigned(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return `${value > 0 ? '+' : ''}${value.toFixed(1)}pp`
}

function TrailDot(props: { cx?: number; cy?: number; payload?: TrailPoint }) {
  const { cx, cy, payload } = props
  if (cx === undefined || cy === undefined || !payload) return null
  return (
    <circle
      cx={cx}
      cy={cy}
      r={payload.isLatest ? 5 : 3}
      fill={payload.color}
      fillOpacity={payload.opacity}
      stroke={payload.isLatest ? 'var(--color-card)' : 'none'}
      strokeWidth={payload.isLatest ? 1.5 : 0}
    />
  )
}

function RrgTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: Array<{ payload?: TrailPoint }>
}) {
  const item = payload?.[0]?.payload
  if (!active || !item) return null
  return (
    <div className="rounded-lg border border-border/70 bg-card px-3 py-2 text-[11px] shadow-lg">
      <p className="font-medium text-foreground">{item.name}</p>
      <p className="mt-1 text-muted-foreground">
        RS-Ratio <span className="num text-foreground">{item.x.toFixed(2)}</span>
      </p>
      <p className="text-muted-foreground">
        RS-Momentum <span className="num text-foreground">{item.y.toFixed(2)}</span>
      </p>
      <p className="text-muted-foreground">
        象限 <span className="text-foreground">{QUADRANT_LABELS[item.quadrant]}</span>
      </p>
      {item.excess !== null && (
        <p className="text-muted-foreground">
          20 日超额 <span className="num text-foreground">{fmtSigned(item.excess)}</span>
        </p>
      )}
      <p className="mt-1 text-[11px] text-muted-foreground/80">{item.date}</p>
    </div>
  )
}

export default function RrgPanel({
  rrg,
  isLoading,
  error,
  onRetry,
}: {
  rrg?: RrgResponse
  isLoading: boolean
  error?: unknown
  onRetry: () => void
}) {
  const pointData = useMemo<TrailPoint[]>(() => {
    if (!rrg) return []
    return rrg.series.flatMap((series) => {
      const color = seriesColor(series.code)
      const count = series.points.length
      return series.points.map((point, index) => ({
        ...point,
        name: series.name,
        code: series.code,
        color,
        isLatest: index === count - 1,
        opacity: 0.18 + 0.82 * ((index + 1) / Math.max(1, count)),
        excess: index === count - 1 ? series.latest.excess_20d : null,
      }))
    })
  }, [rrg])

  const domain = useMemo(() => {
    const xs = pointData.map((point) => point.x)
    const ys = pointData.map((point) => point.y)
    return {
      minX: Math.min(96, ...xs) - 1,
      maxX: Math.max(104, ...xs) + 1,
      minY: Math.min(96, ...ys) - 1,
      maxY: Math.max(104, ...ys) + 1,
    }
  }, [pointData])

  if (isLoading && !rrg) {
    return <SkeletonChart height={320} />
  }

  if (!rrg) {
    return <ErrorState title="RRG 数据加载失败" error={error} onRetry={onRetry} />
  }

  if (rrg.series.length === 0) {
    return (
      <EmptyState
        title="RRG 暂无可绘制的指数"
        description="共同交易日不足或指数日线未回补；请先运行 style_indices / broad_indices 任务。"
      />
    )
  }

  const quadrants: Array<{
    key: RrgQuadrant
    x1: number
    x2: number
    y1: number
    y2: number
    labelPosition: 'insideTopLeft' | 'insideTopRight' | 'insideBottomLeft' | 'insideBottomRight'
  }> = [
    { key: 'improving', x1: domain.minX, x2: 100, y1: 100, y2: domain.maxY, labelPosition: 'insideTopLeft' },
    { key: 'leading', x1: 100, x2: domain.maxX, y1: 100, y2: domain.maxY, labelPosition: 'insideTopRight' },
    { key: 'lagging', x1: domain.minX, x2: 100, y1: domain.minY, y2: 100, labelPosition: 'insideBottomLeft' },
    { key: 'weakening', x1: 100, x2: domain.maxX, y1: domain.minY, y2: 100, labelPosition: 'insideBottomRight' },
  ]

  return (
    <section className="card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="eyebrow">Relative Rotation Graph</span>
          <h3 className="mt-1 text-[15px] font-semibold tracking-[-0.01em] text-foreground">
            风格轮动 RRG
          </h3>
        </div>
        <div className="text-right">
          <p className="num text-[11px] text-muted-foreground">{rrg.as_of}</p>
          <p className="text-[11px] text-muted-foreground">
            基准 {rrg.benchmark_name} · 窗口 {rrg.window} · 尾巴 {rrg.tail}
          </p>
        </div>
      </div>

      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
        x 轴为相对基准的 RS-Ratio，y 轴为 RS-Momentum；以 100 为中枢。
        尾巴显示最近 {rrg.tail} 个交易日，越新越不透明；悬停查看名称与数值。
      </p>

      <div className="mt-3 h-[320px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 18, right: 24, bottom: 8, left: 0 }}>
            <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" />
            <XAxis
              type="number"
              dataKey="x"
              name="RS-Ratio"
              domain={[domain.minX, domain.maxX]}
              tick={{ fontSize: 11, fill: 'var(--color-muted-foreground)' }}
              tickFormatter={(value) => Number(value).toFixed(0)}
              axisLine={{ stroke: 'var(--color-border)' }}
              tickLine={false}
            />
            <YAxis
              type="number"
              dataKey="y"
              name="RS-Momentum"
              domain={[domain.minY, domain.maxY]}
              tick={{ fontSize: 11, fill: 'var(--color-muted-foreground)' }}
              tickFormatter={(value) => Number(value).toFixed(0)}
              width={42}
              axisLine={false}
              tickLine={false}
            />
            {quadrants.map((quadrant) => (
              <ReferenceArea
                key={quadrant.key}
                x1={quadrant.x1}
                x2={quadrant.x2}
                y1={quadrant.y1}
                y2={quadrant.y2}
                fill={QUADRANT_FILLS[quadrant.key]}
                fillOpacity={0.06}
                label={{
                  value: QUADRANT_LABELS[quadrant.key],
                  position: quadrant.labelPosition,
                  fill: 'var(--color-muted-foreground)',
                  fontSize: 11,
                }}
              />
            ))}
            <ReferenceLine x={100} stroke="var(--color-border)" strokeDasharray="4 4" />
            <ReferenceLine y={100} stroke="var(--color-border)" strokeDasharray="4 4" />
            <Tooltip content={<RrgTooltip />} />
            <Scatter data={pointData} shape={<TrailDot />} isAnimationActive={false} />
          </ScatterChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {rrg.series.map((series) => (
          <span
            key={series.code}
            className="badge gap-1.5"
          >
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: seriesColor(series.code) }}
            />
            {series.name}
          </span>
        ))}
      </div>

      <p className="mt-2 text-[12px] font-medium leading-relaxed text-foreground">
        {rrg.readout}
      </p>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-left">
          <caption className="sr-only">RRG 各指数最新 RS-Ratio、RS-Momentum、象限与 20 日超额</caption>
          <thead>
            <tr className="border-b border-border bg-muted/25 text-[11px] text-muted-foreground">
              <th className="py-2 pr-3 font-medium">指数</th>
              <th className="px-2 py-2 font-medium">RS-Ratio</th>
              <th className="px-2 py-2 font-medium">RS-Momentum</th>
              <th className="px-2 py-2 font-medium">象限</th>
              <th className="py-2 pl-2 text-right font-medium">20 日超额</th>
            </tr>
          </thead>
          <tbody>
            {rrg.series.map((series) => (
              <tr key={series.code} className="border-b border-border/50 last:border-0">
                <td className="py-2.5 pr-3">
                  <p className="text-[12px] font-medium text-foreground">{series.name}</p>
                  <p className="num text-[11px] text-muted-foreground">{series.code}</p>
                </td>
                <td className="px-2 py-2.5 num text-[12px] text-foreground">
                  {series.latest.x.toFixed(2)}
                </td>
                <td className="px-2 py-2.5 num text-[12px] text-foreground">
                  {series.latest.y.toFixed(2)}
                </td>
                <td className="px-2 py-2.5">
                  <span className={`rounded-full border px-1.5 py-0.5 text-[11px] ${QUADRANT_STYLES[series.latest.quadrant]}`}>
                    {QUADRANT_LABELS[series.latest.quadrant]}
                  </span>
                </td>
                <td className="py-2.5 pl-2 text-right num text-[12px] text-foreground">
                  {fmtSigned(series.latest.excess_20d)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {rrg.missing.length > 0 && (
        <p className="mt-2 text-[11px] leading-relaxed text-warning">
          未纳入：{rrg.missing.map((item) => `${item.name}（${item.reason}）`).join('；')}
        </p>
      )}

      <details className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
        <summary className="cursor-pointer hover:text-foreground">RRG 口径</summary>
        <div className="mt-1 space-y-1">
          {rrg.caveats.map((item) => (
            <p key={item}>· {item}</p>
          ))}
          <p>· {rrg.disclaimer}</p>
        </div>
      </details>
    </section>
  )
}

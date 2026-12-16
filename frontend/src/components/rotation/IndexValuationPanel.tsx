/**
 * 05 指数估值 / 拥挤度面板（P0）
 * ==============================
 * 数据来自 /compass/crowding?sector_type=index（fact_sector_valuation_daily）。
 * 分位窗口 250 个交易日；缺失显示“—”，不补 0。
 */
import { EmptyState, ErrorState, SkeletonTable } from '../StateViews'
import type { CompassCrowdingItem } from '../../api/compass'

const BROAD_INDEX_POOL = [
  { code: 'sh000300', name: '沪深300' },
  { code: 'sh000905', name: '中证500' },
  { code: 'sh000001', name: '上证指数' },
  { code: 'sz399006', name: '创业板指' },
  { code: 'sh000688', name: '科创50' },
  { code: 'sh000922', name: '中证红利' },
] as const

function fmtNumber(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return value.toFixed(digits)
}

function fmtPct(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return `${value > 0 ? '+' : ''}${value.toFixed(1)}%`
}

function PercentileCell({ value }: { value: number | null }) {
  if (value === null || !Number.isFinite(value)) {
    return <span className="text-[12px] text-muted-foreground">—</span>
  }
  const color = value >= 80
    ? 'var(--color-warning)'
    : value <= 20
      ? 'var(--color-chart-1)'
      : 'var(--color-muted-foreground)'
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-14 overflow-hidden rounded-full bg-border/50">
        <div
          className="h-full rounded-full"
          style={{ width: `${Math.min(100, Math.max(0, value))}%`, backgroundColor: color }}
        />
      </div>
      <span className="num text-[12px] text-foreground">{value}</span>
    </div>
  )
}

function CrowdingBadge({ level }: { level: string }) {
  const tone = level === '过热' || level === '偏热'
    ? 'border-warning/40 text-warning'
    : level === '偏冷'
      ? 'border-chart-1/40 text-chart-1'
      : 'border-border/70 text-muted-foreground'
  return (
    <span className={`rounded-full border px-1.5 py-0.5 text-[11px] ${tone}`}>
      {level || '—'}
    </span>
  )
}

export default function IndexValuationPanel({
  items,
  tradeDate,
  isLoading,
  error,
  onRetry,
}: {
  items: CompassCrowdingItem[]
  tradeDate?: string | null
  isLoading: boolean
  error?: unknown
  onRetry: () => void
}) {
  if (isLoading && items.length === 0) {
    return <SkeletonTable rows={6} cols={7} />
  }

  if (!isLoading && items.length === 0) {
    if (error) {
      return <ErrorState title="指数估值加载失败" error={error} onRetry={onRetry} />
    }
    return (
      <EmptyState
        title="指数估值快照未生成"
        description="运行 index_crowding 任务后展示；当前不回退往期数据。"
      />
    )
  }

  const byCode = new Map(items.map((item) => [item.sector_code, item]))
  const available = BROAD_INDEX_POOL.filter((index) => byCode.has(index.code)).length

  return (
    <section className="card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="eyebrow">Index Valuation</span>
          <h3 className="mt-1 text-[15px] font-semibold tracking-[-0.01em] text-foreground">
            指数估值与拥挤度
          </h3>
        </div>
        <p className="num text-[11px] text-muted-foreground">
          {tradeDate ?? '—'} · 可用 {available}/{BROAD_INDEX_POOL.length}
        </p>
      </div>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-left">
          <caption className="sr-only">
            6 个宽基指数的 PE、PE/PB/股息率历史分位、拥挤度与 20 日涨幅
          </caption>
          <thead>
            <tr className="border-b border-border bg-muted/25 text-[11px] text-muted-foreground">
              <th className="py-2 pr-3 font-medium">指数</th>
              <th className="px-2 py-2 font-medium">PE(TTM)</th>
              <th className="px-2 py-2 font-medium">PE 分位</th>
              <th className="px-2 py-2 font-medium">PB 分位</th>
              <th className="px-2 py-2 font-medium">股息率分位</th>
              <th className="px-2 py-2 font-medium">拥挤度</th>
              <th className="py-2 pl-2 text-right font-medium">20 日涨幅</th>
            </tr>
          </thead>
          <tbody>
            {BROAD_INDEX_POOL.map((index) => {
              const item = byCode.get(index.code)
              const ret = item?.ret20 ?? null
              return (
                <tr key={index.code} className="border-b border-border/50 last:border-0">
                  <td className="py-2.5 pr-3">
                    <p className="text-[12px] font-medium text-foreground">{index.name}</p>
                    <p className="num text-[11px] text-muted-foreground">{index.code}</p>
                  </td>
                  <td className="px-2 py-2.5 num text-[12px] text-foreground">
                    {fmtNumber(item?.pe_median)}
                  </td>
                  <td className="px-2 py-2.5">
                    <PercentileCell value={item?.pe_percentile ?? null} />
                  </td>
                  <td className="px-2 py-2.5">
                    <PercentileCell value={item?.pb_percentile ?? null} />
                  </td>
                  <td className="px-2 py-2.5">
                    <PercentileCell value={item?.dv_percentile ?? null} />
                  </td>
                  <td className="px-2 py-2.5">
                    <CrowdingBadge level={item?.crowding_level ?? '样本不足'} />
                  </td>
                  <td className={`py-2.5 pl-2 text-right num text-[12px] ${
                    ret === null ? 'text-muted-foreground' : ret >= 0 ? 'text-up' : 'text-down'
                  }`}>
                    {fmtPct(ret)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
        分位窗口 250 个交易日，样本不足显示“—”；指数估值由当前成分股聚合，存在幸存者偏差。
        拥挤度只由情绪/成交占比/换手/20 日涨幅加权，不含估值。
      </p>
    </section>
  )
}

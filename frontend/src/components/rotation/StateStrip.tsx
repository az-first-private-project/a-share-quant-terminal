/**
 * 05 状态条：市场阶段 / 配置建议 / 市场温度
 * =========================================
 * 只读 /market/overview，不在前端推算状态或配置。
 */
import { AlertTriangle } from 'lucide-react'
import { ErrorState, SkeletonLine } from '../StateViews'
import { REGIME_STYLES } from '../../lib/market'
import type { AllocationKey, MarketOverview } from '../../types/market'

const ALLOCATION_COLORS: Record<AllocationKey, string> = {
  defensive: 'var(--color-chart-1)',
  offensive: 'var(--color-up)',
  balanced: 'var(--color-brass)',
}

function pct(value: number | undefined): string {
  return value === undefined || !Number.isFinite(value) ? '—' : `${value}%`
}

export default function StateStrip({
  overview,
  isLoading,
  error,
  onRetry,
}: {
  overview?: MarketOverview
  isLoading: boolean
  error?: unknown
  onRetry: () => void
}) {
  if (isLoading && !overview) {
    return (
      <div className="card space-y-3 p-4 sm:p-5" aria-busy="true">
        <SkeletonLine className="h-3 w-28" />
        <SkeletonLine className="h-6 w-52" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((key) => (
            <div key={key} className="inset space-y-2 p-3">
              <SkeletonLine className="h-2.5 w-16" />
              <SkeletonLine className="h-5 w-24" />
              <SkeletonLine className="h-2.5 w-32" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (!overview) {
    return (
      <ErrorState
        title="市场状态加载失败"
        error={error}
        onRetry={onRetry}
      />
    )
  }

  const { regime, allocation, thermometer, meta } = overview
  const style = regime ? REGIME_STYLES[regime.code] : null
  const buckets = new Map<AllocationKey, number>(
    (allocation?.buckets ?? []).map((bucket) => [bucket.key, bucket.pct]),
  )
  const allocationOrder: AllocationKey[] = ['defensive', 'balanced', 'offensive']

  return (
    <section className="card relative overflow-hidden p-4 sm:p-5">
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-brass/70" />

      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="eyebrow">Market State</span>
          <h3 className="mt-1 text-[15px] font-semibold tracking-[-0.01em] text-foreground">
            市场状态
          </h3>
        </div>
        <div className="text-right">
          <p className="num text-[11px] text-muted-foreground">{meta.trade_date}</p>
          <p className="text-[11px] text-muted-foreground">
            {meta.data_quality === 'full' ? '数据完整' : '部分数据未更新'}
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="inset p-3">
          <p className="text-[11px] text-muted-foreground">市场阶段</p>
          {regime && style ? (
            <>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span
                  className="rounded-full border px-2.5 py-0.5 text-[12px] font-medium"
                  style={{ borderColor: style.color, color: style.color }}
                >
                  {regime.label}
                </span>
                <span className="num text-[11px] text-muted-foreground">
                  已持续 {regime.days} 个交易日
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                把握度 <span className="num text-foreground">{regime.confidence.score}</span>
                {' · '}
                {regime.confidence.level}
              </p>
            </>
          ) : (
            <p className="mt-2 text-[12px] text-muted-foreground">数据积累中，暂不输出状态</p>
          )}
        </div>

        <div className="inset p-3">
          <p className="text-[11px] text-muted-foreground">持仓配置建议</p>
          {allocation ? (
            <>
              <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-border/50">
                {allocationOrder.map((key) => {
                  const value = buckets.get(key) ?? 0
                  if (value <= 0) return null
                  return (
                    <div
                      key={key}
                      title={`${key} ${value}%`}
                      className="h-full transition-[width] duration-700"
                      style={{ width: `${value}%`, backgroundColor: ALLOCATION_COLORS[key] }}
                    />
                  )
                })}
              </div>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                防御 <span className="num text-foreground">{pct(buckets.get('defensive'))}</span>
                {' · '}
                均衡 <span className="num text-foreground">{pct(buckets.get('balanced'))}</span>
                {' · '}
                进攻 <span className="num text-foreground">{pct(buckets.get('offensive'))}</span>
              </p>
            </>
          ) : (
            <p className="mt-2 text-[12px] text-muted-foreground">配置建议暂不可用</p>
          )}
        </div>

        <div className="inset p-3">
          <p className="text-[11px] text-muted-foreground">市场温度</p>
          <p className="mt-1 flex items-baseline gap-2">
            <span className="readout text-[26px] leading-none text-foreground">
              {thermometer.current_temp ?? '—'}
            </span>
            <span className="text-[12px] text-muted-foreground">{thermometer.current_label}</span>
          </p>
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            {thermometer.week_trend || '周趋势暂不可用'}
            {thermometer.week_slope !== null && (
              <>
                {' · 较周均 '}
                <span className="num text-foreground">
                  {thermometer.week_slope > 0 ? '+' : ''}
                  {thermometer.week_slope}
                </span>
              </>
            )}
          </p>
        </div>
      </div>

      {regime?.headline && (
        <p className="mt-3 text-[13px] font-medium leading-relaxed text-foreground">
          {regime.headline}
        </p>
      )}
      {thermometer.emotion_conclusion && (
        <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
          {thermometer.emotion_conclusion}
        </p>
      )}

      {meta.stale_fields.length > 0 && (
        <p className="mt-2 flex items-start gap-1.5 rounded-lg border border-warning/25 bg-warning/[0.06] px-2.5 py-1.5 text-[11px] leading-relaxed text-warning">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          缺失字段：{meta.stale_fields.join('、')}；相关结论仅作参考。
        </p>
      )}
    </section>
  )
}

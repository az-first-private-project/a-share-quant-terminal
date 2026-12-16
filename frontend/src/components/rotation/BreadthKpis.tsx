/**
 * 05 市场宽度 KPI（P2）
 * =====================
 * MA 站上率、4% 突破/跌破、T2108、ERP 分位。
 * 只读 /market/breadth；缺失显示“—”，不补 0。
 */
import { EmptyState, ErrorState, SkeletonCard } from '../StateViews'
import type { BreadthResponse } from '../../types/rotation'

function pct(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return `${(value * 100).toFixed(digits)}%`
}

function num(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return value.toFixed(digits)
}

function ratio(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return value.toFixed(2)
}

function maTone(value: number | null): string {
  if (value === null) return 'var(--color-muted-foreground)'
  if (value >= 0.6) return 'var(--color-up)'
  if (value >= 0.4) return 'var(--color-brass)'
  return 'var(--color-down)'
}

function MaRow({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="mt-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[11px] text-muted-foreground">{label}</span>
        <span className="num text-[11px] text-foreground">{pct(value)}</span>
      </div>
      <div className="mt-1 h-1 overflow-hidden rounded-full bg-border/50">
        <div
          className="h-full rounded-full"
          style={{
            width: `${Math.min(100, Math.max(0, (value ?? 0) * 100))}%`,
            backgroundColor: maTone(value),
          }}
        />
      </div>
    </div>
  )
}

export default function BreadthKpis({
  breadth,
  isLoading,
  error,
  onRetry,
}: {
  breadth?: BreadthResponse
  isLoading: boolean
  error?: unknown
  onRetry: () => void
}) {
  if (isLoading && !breadth) {
    return <SkeletonCard lines={5} />
  }

  if (!breadth) {
    if (error) {
      return <ErrorState title="市场宽度加载失败" error={error} onRetry={onRetry} />
    }
    return <EmptyState title="市场宽度数据准备中" />
  }

  const ratio5Tone = breadth.ratio5 === null
    ? 'text-muted-foreground'
    : breadth.ratio5 >= 1 ? 'text-up' : 'text-down'
  const ratio10Tone = breadth.ratio10 === null
    ? 'text-muted-foreground'
    : breadth.ratio10 >= 1 ? 'text-up' : 'text-down'

  return (
    <section className="card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="eyebrow">Market Breadth</span>
          <h3 className="mt-1 text-[15px] font-semibold tracking-[-0.01em] text-foreground">
            市场宽度
          </h3>
        </div>
        <div className="text-right">
          <p className="num text-[11px] text-muted-foreground">{breadth.trade_date}</p>
          <p className="text-[11px] text-muted-foreground">
            有效样本 {breadth.sample_size} 只
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="inset p-3">
          <p className="text-[11px] text-muted-foreground">MA 宽度 · 站上比例</p>
          <MaRow label="MA20" value={breadth.above_ma20_ratio} />
          <MaRow label="MA60" value={breadth.above_ma60_ratio} />
          <MaRow label="MA120" value={breadth.above_ma120_ratio} />
        </div>

        <div className="inset p-3">
          <p className="text-[11px] text-muted-foreground">4% 突破 / 跌破</p>
          <p className="mt-1.5 flex items-baseline gap-3">
            <span className="num text-[20px] leading-none text-up">{breadth.up4 ?? '—'}</span>
            <span className="text-[11px] text-muted-foreground">突破</span>
            <span className="num text-[20px] leading-none text-down">{breadth.down4 ?? '—'}</span>
            <span className="text-[11px] text-muted-foreground">跌破</span>
          </p>
          <p className="mt-2 text-[11px] text-muted-foreground">
            5 日比率 <span className={`num ${ratio5Tone}`}>{ratio(breadth.ratio5)}</span>
            {' · '}
            10 日比率 <span className={`num ${ratio10Tone}`}>{ratio(breadth.ratio10)}</span>
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">比率 &gt; 1 表示突破占优</p>
        </div>

        <div className="inset p-3">
          <p className="text-[11px] text-muted-foreground">T2108</p>
          <p className="mt-1 flex items-baseline gap-2">
            <span className="readout text-[24px] leading-none text-foreground">
              {breadth.t2108 === null ? '—' : `${breadth.t2108.toFixed(1)}%`}
            </span>
            <span className="text-[11px] text-muted-foreground">40 日均线之上</span>
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border/50">
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.min(100, Math.max(0, breadth.t2108 ?? 0))}%`,
                backgroundColor: 'var(--color-chart-1)',
              }}
            />
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            高于 80 偏热，低于 25 偏冷
          </p>
        </div>

        <div className="inset p-3">
          <p className="text-[11px] text-muted-foreground">ERP / 股债性价比</p>
          <p className="mt-1 flex items-baseline gap-2">
            <span className="readout text-[24px] leading-none text-foreground">
              {num(breadth.erp)}%
            </span>
            <span className="text-[11px] text-muted-foreground">近 750 日</span>
          </p>
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            分位 <span className="num text-foreground">{num(breadth.erp_percentile_750d, 1)}%</span>
            {' · '}
            10Y <span className="num text-foreground">{num(breadth.cn_10y)}%</span>
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            分位越高，股票相对债券越便宜
          </p>
        </div>
      </div>

      {breadth.quality_warnings.length > 0 && (
        <p className="mt-2 text-[11px] leading-relaxed text-warning">
          {breadth.quality_warnings.join('；')}
        </p>
      )}
      <details className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
        <summary className="cursor-pointer hover:text-foreground">宽度口径</summary>
        <div className="mt-1 space-y-1">
          {breadth.caveats.map((item) => (
            <p key={item}>· {item}</p>
          ))}
          <p>· {breadth.disclaimer}</p>
        </div>
      </details>
    </section>
  )
}

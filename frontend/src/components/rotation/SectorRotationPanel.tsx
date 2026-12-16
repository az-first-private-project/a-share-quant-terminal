/**
 * 05 板块四相位（P2）
 * ===================
 * 行业 20 日收益、相对沪深300 超额、横截面离散度与四相位。
 * 只读 /market/rotation/sectors；点击板块跳到仓位罗盘的拥挤度详情。
 */
import { Link } from 'react-router-dom'
import { EmptyState, ErrorState, SkeletonTable } from '../StateViews'
import type {
  SectorPhase,
  SectorRotationItem,
  SectorRotationResponse,
} from '../../types/rotation'

const PHASE_STYLES: Record<SectorPhase, string> = {
  强势延续: 'border-up/40 text-up',
  强势反转: 'border-warning/40 text-warning',
  弱势反弹: 'border-chart-1/40 text-chart-1',
  弱势延续: 'border-down/40 text-down',
}

function fmtPct(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return `${value > 0 ? '+' : ''}${value.toFixed(1)}%`
}

function paceTone(pace: string): string {
  if (pace === '快速轮动/剧烈分化') return 'border-warning/40 text-warning'
  if (pace === '结构化行情') return 'border-brass/40 text-brass-strong dark:text-brass'
  return 'border-border/70 text-muted-foreground'
}

function crowdingTone(level: string): string {
  if (level === '过热' || level === '偏热') return 'border-warning/40 text-warning'
  if (level === '偏冷') return 'border-chart-1/40 text-chart-1'
  return 'border-border/70 text-muted-foreground'
}

function ItemRow({ item }: { item: SectorRotationItem }) {
  return (
    <tr className="border-b border-border/50 last:border-0">
      <td className="py-2 pr-3">
        <Link
          to={`/compass?tab=crowding&sector=${encodeURIComponent(item.code)}`}
          className="text-[12px] font-medium text-foreground hover:text-brass-strong dark:hover:text-brass"
          title="在仓位罗盘中查看该板块"
        >
          {item.name}
        </Link>
        <p className="num text-[11px] text-muted-foreground">{item.code}</p>
      </td>
      <td className="px-2 py-2 num text-[11px] text-muted-foreground">{fmtPct(item.ret_5d)}</td>
      <td className="px-2 py-2 num text-[11px] text-foreground">{fmtPct(item.ret_20d)}</td>
      <td className={`px-2 py-2 num text-[11px] ${
        item.excess_20d === null ? 'text-muted-foreground' : item.excess_20d >= 0 ? 'text-up' : 'text-down'
      }`}>
        {fmtPct(item.excess_20d)}
      </td>
      <td className="px-2 py-2">
        <span className={`rounded-full border px-1.5 py-0.5 text-[11px] ${PHASE_STYLES[item.phase]}`}>
          {item.phase}
        </span>
      </td>
      <td className="px-2 py-2 num text-[11px] text-foreground">
        {item.pe_percentile === null ? '—' : item.pe_percentile}
      </td>
      <td className="py-2 pl-2">
        <span className={`rounded-full border px-1.5 py-0.5 text-[11px] ${crowdingTone(item.crowding_level)}`}>
          {item.crowding_level}
        </span>
      </td>
    </tr>
  )
}

export default function SectorRotationPanel({
  rotation,
  isLoading,
  error,
  onRetry,
}: {
  rotation?: SectorRotationResponse
  isLoading: boolean
  error?: unknown
  onRetry: () => void
}) {
  if (isLoading && !rotation) {
    return <SkeletonTable rows={8} cols={7} />
  }

  if (!rotation) {
    if (error) {
      return <ErrorState title="板块轮动加载失败" error={error} onRetry={onRetry} />
    }
    return <EmptyState title="板块轮动数据准备中" />
  }

  if (rotation.items.length === 0) {
    return (
      <EmptyState
        title="暂无板块轮动数据"
        description="行业板块日线或基准日线不足；请先运行板块采集与回补任务。"
      />
    )
  }

  const leaders = rotation.items.slice(0, 6)
  const laggards = rotation.items.slice(-6).reverse()

  return (
    <section className="card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="eyebrow">Sector Rotation</span>
          <h3 className="mt-1 text-[15px] font-semibold tracking-[-0.01em] text-foreground">
            板块四相位
          </h3>
        </div>
        <div className="text-right">
          <p className="num text-[11px] text-muted-foreground">
            {rotation.as_of} · {rotation.window} 日
          </p>
          <p className="text-[11px] text-muted-foreground">
            基准 {rotation.meta.benchmark_name} · {rotation.meta.item_count} 个行业
          </p>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className={`rounded-full border px-2 py-0.5 text-[11px] ${paceTone(rotation.pace)}`}>
          {rotation.pace}
        </span>
        <span className="rounded-full border border-border/70 bg-muted/25 px-2 py-0.5 text-[11px] text-muted-foreground">
          σ {rotation.dispersion === null ? '—' : `${rotation.dispersion.toFixed(1)}pp`}
        </span>
        {(Object.keys(rotation.phase_counts) as SectorPhase[]).map((phase) => (
          <span
            key={phase}
            className="rounded-full border border-border/70 bg-muted/25 px-2 py-0.5 text-[11px] text-muted-foreground"
          >
            {phase} <span className="num text-foreground">{rotation.phase_counts[phase]}</span>
          </span>
        ))}
      </div>

      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
        按 20 日相对沪深300 超额排序：上方为领先 6 个行业，下方为落后 6 个行业。
        相位由窗口前后半段收益的横截面中位数切分。
      </p>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-left">
          <caption className="sr-only">板块四相位、5/20 日收益、超额、PE 分位与拥挤度</caption>
          <thead>
            <tr className="border-b border-border bg-muted/25 text-[11px] text-muted-foreground">
              <th className="py-2 pr-3 font-medium">板块</th>
              <th className="px-2 py-2 font-medium">5 日</th>
              <th className="px-2 py-2 font-medium">20 日</th>
              <th className="px-2 py-2 font-medium">超额</th>
              <th className="px-2 py-2 font-medium">相位</th>
              <th className="px-2 py-2 font-medium">PE 分位</th>
              <th className="py-2 pl-2 font-medium">拥挤度</th>
            </tr>
          </thead>
          <tbody>
            <tr className="bg-muted/20">
              <td colSpan={7} className="px-2 py-1.5 text-[11px] font-medium text-foreground">
                领先 6 · 20 日超额最高
              </td>
            </tr>
            {leaders.map((item) => (
              <ItemRow key={item.code} item={item} />
            ))}
            <tr className="bg-muted/20">
              <td colSpan={7} className="px-2 py-1.5 text-[11px] font-medium text-foreground">
                落后 6 · 20 日超额最低
              </td>
            </tr>
            {laggards.map((item) => (
              <ItemRow key={item.code} item={item} />
            ))}
          </tbody>
        </table>
      </div>

      {rotation.missing.length > 0 && (
        <p className="mt-2 text-[11px] leading-relaxed text-warning">
          未纳入：{rotation.missing.map((item) => `${item.name}（${item.reason}）`).join('；')}
        </p>
      )}

      <details className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
        <summary className="cursor-pointer hover:text-foreground">板块相位口径</summary>
        <div className="mt-1 space-y-1">
          {rotation.caveats.map((item) => (
            <p key={item}>· {item}</p>
          ))}
          <p>· {rotation.disclaimer}</p>
        </div>
      </details>
    </section>
  )
}

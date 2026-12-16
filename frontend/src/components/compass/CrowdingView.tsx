import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  DEMO_MODE, fetchCompassCrowding, fetchCompassCrowdingDemo,
  type CompassCrowdingItem, type CompassToday,
} from '../../api/compass'
import { sortCrowding } from '../../lib/compass'
import { cn } from '../../lib/utils'
import { EmptyState, ErrorState, SkeletonCard } from '../StateViews'
import CrowdingTable from './CrowdingTable'
import CrowdingDetail from './CrowdingDetail'

const SORT_OPTIONS = [
  ['crowding_score', '拥挤分'],
  ['pe_median', 'PE 中位'],
  ['pb_median', 'PB 中位'],
  ['amount_share', '成交占比'],
  ['ret20', '20 日涨幅'],
  ['sentiment_percentile', '情绪分位'],
  ['main_net_inflow_5d', '5 日资金'],
] as const

const TYPE_OPTIONS = [
  ['all', '全部'],
  ['industry', '行业'],
  ['concept', '主题'],
  ['index', '指数'],
] as const

function SummaryChip({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <span className={cn('badge font-mono', tone)}>
      {label} {value}
    </span>
  )
}

export default function CrowdingView({
  today,
  focusSector,
  onFocusHandled,
}: {
  today?: CompassToday
  focusSector: string | null
  onFocusHandled: () => void
}) {
  const [search, setSearch] = useState('')
  const [sectorType, setSectorType] = useState<'all' | 'industry' | 'concept' | 'index'>('all')
  const [sortKey, setSortKey] = useState('crowding_score')
  const [order, setOrder] = useState<'asc' | 'desc'>('desc')
  const [extreme, setExtreme] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)

  const query = useQuery({
    queryKey: ['compass', 'crowding'],
    queryFn: () => (
      DEMO_MODE
        ? fetchCompassCrowdingDemo()
        : fetchCompassCrowding(undefined, { limit: 200 })
    ),
    staleTime: 60_000,
  })

  useEffect(() => {
    if (focusSector) {
      setSelected(focusSector)
      onFocusHandled()
    }
  }, [focusSector, onFocusHandled])

  const outputCodes = useMemo(
    () => new Set((today?.candidates ?? []).map((item) => item.sector_code)),
    [today],
  )
  const rejectedCodes = useMemo(
    () => new Set((today?.rejected ?? []).map((item) => item.sector_code)),
    [today],
  )

  const items = useMemo(() => {
    let rows: CompassCrowdingItem[] = query.data?.items ?? []
    if (sectorType !== 'all') {
      rows = rows.filter((item) => item.sector_type === sectorType)
    }
    const keyword = search.trim().toLowerCase()
    if (keyword) {
      rows = rows.filter((item) => (
        item.sector_name.toLowerCase().includes(keyword)
        || item.sector_code.toLowerCase().includes(keyword)
      ))
    }
    if (extreme) {
      rows = rows.filter((item) => (
        item.crowding_score !== null
        && (item.crowding_score >= 90 || item.crowding_score <= 30)
      ))
    }
    return sortCrowding(rows, sortKey, order)
  }, [query.data, sectorType, search, extreme, sortKey, order])

  const handleSort = (key: string) => {
    if (key === sortKey) {
      setOrder(order === 'desc' ? 'asc' : 'desc')
    } else {
      setSortKey(key)
      setOrder('desc')
    }
  }

  if (query.isPending) {
    return (
      <div className="mt-6 space-y-3">
        <SkeletonCard lines={3} />
        <SkeletonCard lines={8} />
      </div>
    )
  }
  if (query.isError) {
    return <ErrorState className="mt-6" error={query.error} onRetry={() => query.refetch()} />
  }

  const data = query.data
  if (!data || data.items.length === 0) {
    const emptyCopy = data?.empty_reason === 'no_trade_calendar'
      ? '缺少交易日历与行情数据，请先完成数据初始化。'
      : data?.empty_reason === 'current_not_ready'
        ? '当前交易日尚未生成估值/拥挤度快照，请等待盘后任务完成；本页不回退展示往期数据。'
        : '当前筛选下没有板块或指数。'
    return (
      <EmptyState
        className="mt-6"
        title="当前交易日暂无拥挤度数据"
        description={emptyCopy}
      />
    )
  }

  const summary = data.summary
  const freshness = data.freshness.find((item) => item.dataset === 'sector_valuation')
  const indexFreshness = data.freshness.find((item) => item.dataset === 'index_crowding')

  return (
    <section className="pt-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border/70 pb-5">
        <div>
          <div className="eyebrow">全板块与指数 · 与今日结论无关</div>
          <h2 className="mt-2 text-[26px] font-semibold tracking-[-0.02em] sm:text-[28px]">板块与指数拥挤度</h2>
          <p className="mt-2 max-w-2xl text-[12px] leading-6 text-muted-foreground">
            仅展示当前交易日的估值位置与交易热度，覆盖目标池全部已采集板块与主流宽基/策略指数；
            当日快照未就绪时返回空，不回退往期数据。拥挤分只看交易热度，估值位置单独展示。
          </p>
        </div>
        <div className="text-right text-[11px] leading-5 text-muted-foreground">
          <div>数据日期 <b className="font-mono text-foreground">{data.trade_date ?? '—'}</b></div>
          <div>覆盖 {data.count} 个标的</div>
          {freshness && (
            <div>估值任务 {freshness.status}{freshness.last_trade_date ? ` · ${freshness.last_trade_date}` : ''}</div>
          )}
          {indexFreshness && (
            <div>指数任务 {indexFreshness.status}{indexFreshness.last_trade_date ? ` · ${indexFreshness.last_trade_date}` : ''}</div>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        <SummaryChip label="过热" value={summary.hot} tone="text-up" />
        <SummaryChip label="偏热" value={summary.warm} tone="text-warning" />
        <SummaryChip label="正常" value={summary.normal} />
        <SummaryChip label="偏冷" value={summary.cold} tone="text-muted-foreground" />
        <SummaryChip label="样本不足" value={summary.insufficient} tone="text-muted-foreground" />
        <span className="badge font-mono">
          PE 覆盖 {summary.pe_coverage === null ? '—' : `${(summary.pe_coverage * 100).toFixed(0)}%`}
          {' · '}
          PB 覆盖 {summary.pb_coverage === null ? '—' : `${(summary.pb_coverage * 100).toFixed(0)}%`}
        </span>
      </div>

      {(data.stale || data.quality_warnings.length > 0) && (
        <div className="mt-4 rounded-xl border border-warning/30 bg-warning/[0.07] px-3.5 py-2.5 text-[11px] leading-5 text-warning">
          {data.stale && <div>板块/指数估值数据落后最新交易日，请检查 sector_valuation / index_crowding 任务。</div>}
          {data.quality_warnings.map((warning) => (
            <div key={warning}>{warning}</div>
          ))}
        </div>
      )}

      <div className="card mt-4 flex flex-wrap items-center gap-2 p-3">
        <label className="select-pill gap-2">
          <span className="text-[11px] text-muted-foreground">搜索</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="板块名称 / 代码"
            className="w-32 bg-transparent text-[12px] outline-none placeholder:text-muted-foreground/60"
            maxLength={32}
          />
        </label>
        <div className="seg" role="group" aria-label="标的类型">
          {TYPE_OPTIONS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSectorType(key)}
              data-active={sectorType === key}
              className="seg-item"
            >
              {label}
            </button>
          ))}
        </div>
        <label className="select-pill">
          <select
            value={sortKey}
            onChange={(event) => setSortKey(event.target.value)}
            aria-label="排序字段"
          >
            {SORT_OPTIONS.map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => setOrder(order === 'desc' ? 'asc' : 'desc')}
          className="btn btn-sm"
        >
          {order === 'desc' ? '降序' : '升序'}
        </button>
        <label className="flex cursor-pointer items-center gap-2 text-[12px] text-muted-foreground">
          <input
            type="checkbox"
            checked={extreme}
            onChange={(event) => setExtreme(event.target.checked)}
            className="accent-[var(--color-brass)]"
          />
          只看极端（≥90 或 ≤30）
        </label>
        <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">当前 {items.length} 个</span>
      </div>

      <div className="mt-4">
        <CrowdingTable
          items={items}
          sortKey={sortKey}
          order={order}
          onSort={handleSort}
          onSelect={setSelected}
          outputCodes={outputCodes}
          rejectedCodes={rejectedCodes}
        />
      </div>

      <CrowdingDetail
        sectorCode={selected}
        onClose={() => setSelected(null)}
      />
    </section>
  )
}

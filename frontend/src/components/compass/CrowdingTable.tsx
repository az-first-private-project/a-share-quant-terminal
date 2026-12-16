import type { CompassCrowdingItem } from '../../api/compass'
import { crowdingTone, formatYi } from '../../lib/compass'
import { cn } from '../../lib/utils'

interface CrowdingTableProps {
  items: CompassCrowdingItem[]
  sortKey: string
  order: 'asc' | 'desc'
  onSort: (key: string) => void
  onSelect: (sectorCode: string) => void
  outputCodes: Set<string>
  rejectedCodes: Set<string>
}

const GRID = 'grid grid-cols-[minmax(150px,1.5fr)_56px_88px_48px_58px_48px_70px_86px_86px_62px_58px_84px_88px] gap-2 items-center'

function num(value: number | null | undefined, digits = 1, suffix = ''): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return `${value.toFixed(digits)}${suffix}`
}

function percentile(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  return `${value}`
}

function ratio(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  return `${(value * 100).toFixed(0)}%`
}

function todayTag(
  code: string,
  outputCodes: Set<string>,
  rejectedCodes: Set<string>,
): { text: string; tone: string } {
  if (outputCodes.has(code)) return { text: '输出', tone: 'text-brass-strong dark:text-brass' }
  if (rejectedCodes.has(code)) return { text: '未入选', tone: 'text-muted-foreground' }
  return { text: '—', tone: 'text-muted-foreground/60' }
}

function SortHeader({
  label,
  value,
  align = 'right',
  sortKey,
  order,
  onSort,
}: {
  label: string
  value: string
  align?: 'left' | 'center' | 'right'
  sortKey: string
  order: 'asc' | 'desc'
  onSort: (key: string) => void
}) {
  const active = sortKey === value
  return (
    <button
      type="button"
      onClick={() => onSort(value)}
      className={cn(
        'w-full text-[11px] tracking-[0.08em] hover:text-foreground',
        active ? 'text-foreground' : 'text-muted-foreground',
        align === 'right' && 'text-right',
        align === 'center' && 'text-center',
      )}
    >
      {label}{active ? (order === 'desc' ? ' ↓' : ' ↑') : ''}
    </button>
  )
}

export default function CrowdingTable({
  items,
  sortKey,
  order,
  onSort,
  onSelect,
  outputCodes,
  rejectedCodes,
}: CrowdingTableProps) {
  if (items.length === 0) {
    return (
      <p className="card px-4 py-8 text-center text-[12px] text-muted-foreground">
        当前筛选下没有标的。
      </p>
    )
  }

  return (
    <div>
      <div className="space-y-3 md:hidden">
        {items.map((item) => {
          const tag = item.sector_type === 'index'
            ? { text: '—', tone: 'text-muted-foreground/60' }
            : todayTag(item.sector_code, outputCodes, rejectedCodes)
          return (
            <button
              key={item.sector_code}
              type="button"
              onClick={() => onSelect(item.sector_code)}
              className="card w-full px-3.5 py-3 text-left transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-[13px] font-medium">{item.sector_name}</span>
                <span className={cn('shrink-0 text-[11px] font-medium', tag.tone)}>{tag.text}</span>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px]">
                <span className={crowdingTone(item.crowding_level)}>
                  拥挤 {item.crowding_score ?? '—'} · {item.crowding_level}
                </span>
                <span className="font-mono text-muted-foreground">
                  PE {num(item.pe_median)} · PB {num(item.pb_median)}
                </span>
              </div>
            </button>
          )
        })}
      </div>

      <div className="card hidden overflow-hidden md:block">
        <div className="overflow-x-auto scrollbar-thin">
          <div className="min-w-[1180px]">
            <div className={cn(GRID, 'border-b border-border bg-muted/25 px-3 pb-2.5 pt-3')}>
              <span className="text-[11px] tracking-[0.06em] text-muted-foreground">板块 / 指数</span>
              <span className="text-center text-[11px] tracking-[0.06em] text-muted-foreground">今日</span>
              <SortHeader label="拥挤分" value="crowding_score" sortKey={sortKey} order={order} onSort={onSort} />
              <SortHeader label="情绪" value="sentiment_percentile" sortKey={sortKey} order={order} onSort={onSort} />
              <SortHeader label="成交占比" value="amount_share" sortKey={sortKey} order={order} onSort={onSort} />
              <SortHeader label="换手" value="turnover_percentile" align="center" sortKey={sortKey} order={order} onSort={onSort} />
              <SortHeader label="20日" value="ret20" sortKey={sortKey} order={order} onSort={onSort} />
              <SortHeader label="PE 中位" value="pe_median" sortKey={sortKey} order={order} onSort={onSort} />
              <SortHeader label="PB 中位" value="pb_median" sortKey={sortKey} order={order} onSort={onSort} />
              <SortHeader label="股息率" value="dv_median" sortKey={sortKey} order={order} onSort={onSort} />
              <span className="text-right text-[11px] tracking-[0.06em] text-muted-foreground">亏损</span>
              <SortHeader label="5日资金" value="main_net_inflow_5d" sortKey={sortKey} order={order} onSort={onSort} />
              <span className="text-right text-[11px] tracking-[0.06em] text-muted-foreground">ETF / 样本</span>
            </div>

            {items.map((item) => {
              const tag = item.sector_type === 'index'
                ? { text: '—', tone: 'text-muted-foreground/60' }
                : todayTag(item.sector_code, outputCodes, rejectedCodes)
              return (
                <button
                  key={item.sector_code}
                  type="button"
                  onClick={() => onSelect(item.sector_code)}
                  className={cn(
                    GRID,
                    'w-full border-b border-border/50 px-3 py-3 text-left transition-colors last:border-b-0 hover:bg-muted/30',
                  )}
                >
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 truncate text-[12px] font-medium">
                      <span className="truncate">{item.sector_name}</span>
                      {item.sector_type === 'index' && (
                        <span className="badge shrink-0">指数</span>
                      )}
                    </span>
                    <span className="mt-0.5 block font-mono text-[11px] text-muted-foreground">
                      {item.sector_code}
                    </span>
                  </span>
                <span className={cn('text-center text-[11px]', tag.tone)}>{tag.text}</span>
                <span className="text-right">
                  <span className={cn('block font-mono text-[12px]', crowdingTone(item.crowding_level))}>
                    {item.crowding_score ?? '—'}
                  </span>
                  <span className={cn('block text-[11px]', crowdingTone(item.crowding_level))}>
                    {item.crowding_level}
                  </span>
                </span>
                <span className="text-right font-mono text-[11px]">
                  {percentile(item.sentiment_percentile)}
                </span>
                <span className="text-right font-mono text-[11px]">
                  {percentile(item.amount_share_percentile)}
                </span>
                <span className="text-center font-mono text-[11px]">
                  {percentile(item.turnover_percentile)}
                </span>
                <span className="text-right">
                  <span className={cn(
                    'block font-mono text-[11px]',
                    (item.ret20 ?? 0) >= 0 ? 'text-up' : 'text-down',
                  )}>
                    {num(item.ret20, 1, '%')}
                  </span>
                  <span className="block text-[11px] text-muted-foreground">
                    分位 {percentile(item.ret20_percentile)}
                  </span>
                </span>
                <span className="text-right">
                  <span className="block font-mono text-[11px]">{num(item.pe_median)}</span>
                  <span className="block text-[11px] text-muted-foreground">
                    分位 {percentile(item.pe_percentile)}
                  </span>
                </span>
                <span className="text-right">
                  <span className="block font-mono text-[11px]">{num(item.pb_median)}</span>
                  <span className="block text-[11px] text-muted-foreground">
                    分位 {percentile(item.pb_percentile)}
                  </span>
                </span>
                <span className="text-right">
                  <span className="block font-mono text-[11px]">{num(item.dv_median, 2, '%')}</span>
                  <span className="block text-[11px] text-muted-foreground">
                    分位 {percentile(item.dv_percentile)}
                  </span>
                </span>
                <span className="text-right font-mono text-[11px]">
                  {ratio(item.loss_ratio)}
                </span>
                <span className={cn(
                  'text-right font-mono text-[11px]',
                  (item.main_net_inflow_5d ?? 0) >= 0 ? 'text-up' : 'text-down',
                )}>
                  {formatYi(item.main_net_inflow_5d)}
                </span>
                <span className="text-right">
                  <span className="block font-mono text-[11px]">{item.etf_code ?? '—'}</span>
                  <span className="block text-[11px] text-muted-foreground">
                    样本 {item.valid_pe_count}/{item.member_count}
                  </span>
                </span>
              </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

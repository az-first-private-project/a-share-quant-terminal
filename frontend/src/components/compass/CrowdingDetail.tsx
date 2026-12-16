import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import {
  fetchCompassCrowdingDetail,
} from '../../api/compass'
import { formatYi } from '../../lib/compass'
import { ErrorState, SkeletonCard } from '../StateViews'

function n(value: number | null | undefined, digits = 1, suffix = ''): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return `${value.toFixed(digits)}${suffix}`
}

function p(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  return `${value}`
}

function r(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  return `${(value * 100).toFixed(0)}%`
}

function Metric({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="inset px-3 py-3">
      <div className="text-[11px] tracking-[0.06em] text-muted-foreground">{label}</div>
      <div className="mt-1.5 font-mono text-[16px] leading-none">{value}</div>
      {sub && <div className="mt-1.5 text-[11px] leading-4 text-muted-foreground">{sub}</div>}
    </div>
  )
}

function SectionTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <h3 className="text-[12px] font-semibold tracking-[0.06em]">{title}</h3>
      {hint && <span className="text-[11px] text-muted-foreground">{hint}</span>}
    </div>
  )
}

export default function CrowdingDetail({
  sectorCode,
  onClose,
}: {
  sectorCode: string | null
  onClose: () => void
}) {
  const query = useQuery({
    queryKey: ['compass', 'crowding', 'detail', sectorCode],
    queryFn: () => fetchCompassCrowdingDetail(sectorCode as string),
    enabled: Boolean(sectorCode),
    staleTime: 60_000,
  })
  const detail = query.data
  const isIndex = detail?.sector.sector_type === 'index'
  const scope = isIndex ? '指数' : '行业'

  return (
    <AnimatePresence>
      {sectorCode && (
        <>
          <motion.div
            className="fixed inset-0 z-50 bg-foreground/30"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.aside
            className="fixed inset-y-0 right-0 z-50 w-[min(620px,96vw)] overflow-auto border-l border-border bg-card p-5 shadow-2xl sm:p-6"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
            role="dialog"
            aria-label={isIndex ? '指数拥挤度详情' : '板块拥挤度详情'}
          >
            <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
              <div>
                <div className="eyebrow">{isIndex ? '指数拥挤度 · 估值位置' : '板块拥挤度 · 估值位置'}</div>
                <h3 className="mt-2 text-[22px] font-semibold tracking-[-0.02em]">
                  {detail?.sector.sector_name ?? sectorCode}
                </h3>
                <div className="mt-1 font-mono text-[11px] text-muted-foreground">
                  {sectorCode}
                  {detail && ` · ${detail.trade_date}`}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="btn btn-sm shrink-0"
                aria-label="关闭"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {query.isPending && (
              <div className="mt-5 space-y-3">
                <SkeletonCard lines={4} />
                <SkeletonCard lines={5} />
              </div>
            )}
            {query.isError && (
              <ErrorState className="mt-5" error={query.error} onRetry={() => query.refetch()} />
            )}

            {detail && (
              <>
                <div className="mt-5">
                  <SectionTitle title="估值" hint="中位数为当日有效成分聚合" />
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <Metric label="PE 中位" value={n(detail.sector.pe_median)} sub={`P25 ${n(detail.sector.pe_p25)} / P75 ${n(detail.sector.pe_p75)}`} />
                    <Metric label="PE 历史分位" value={p(detail.sector.pe_percentile)} sub={`${scope}内 250 日`} />
                    <Metric label="PE 横截面分位" value={p(detail.sector.pe_cross_percentile)} sub={isIndex ? '指数池当日' : '全行业当日'} />
                    <Metric label="PB 中位" value={n(detail.sector.pb_median)} sub={`P25 ${n(detail.sector.pb_p25)} / P75 ${n(detail.sector.pb_p75)}`} />
                    <Metric label="PB 历史分位" value={p(detail.sector.pb_percentile)} sub={`${scope}内 250 日`} />
                    <Metric label="PB 横截面分位" value={p(detail.sector.pb_cross_percentile)} sub={isIndex ? '指数池当日' : '全行业当日'} />
                    <Metric label="股息率中位" value={n(detail.sector.dv_median, 2, '%')} sub={`分位 ${p(detail.sector.dv_percentile)}`} />
                    <Metric label="亏损股占比" value={r(detail.sector.loss_ratio)} sub="PE<=0 / 有 PE 数据" />
                    <Metric label="有效样本" value={`${detail.sector.valid_pe_count}/${detail.sector.member_count}`} sub={`PB ${detail.sector.valid_pb_count}/${detail.sector.member_count}`} />
                  </div>
                </div>

                <div className="mt-5">
                  <SectionTitle title="拥挤与资金" hint="拥挤分不含估值" />
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <Metric
                      label="拥挤分"
                      value={detail.sector.crowding_score === null ? '—' : `${detail.sector.crowding_score}`}
                      sub={detail.sector.crowding_level}
                    />
                    <Metric label="情绪分位" value={p(detail.sector.sentiment_percentile)} />
                    <Metric label="成交占比分位" value={p(detail.sector.amount_share_percentile)} />
                    <Metric label="换手分位" value={p(detail.sector.turnover_percentile)} />
                    <Metric label="20 日涨幅" value={n(detail.sector.ret20, 1, '%')} sub={`分位 ${p(detail.sector.ret20_percentile)}`} />
                    <Metric label="近 5 日主力" value={formatYi(detail.sector.main_net_inflow_5d)} sub="合计净流入" />
                  </div>
                </div>

                <div className="mt-5">
                  <SectionTitle title="ETF 可执行性" />
                  {detail.sector.etf_code ? (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <Metric label="ETF" value={detail.sector.etf_code} sub={detail.sector.etf_name ?? ''} />
                      <Metric label="溢价率" value={n(detail.sector.etf_premium_rate, 2, '%')} />
                      <Metric label="规模" value={formatYi(detail.sector.etf_aum)} />
                      <Metric label="20 日均额" value={formatYi(detail.sector.etf_adv20)} />
                    </div>
                  ) : (
                    <p className="rounded-xl border border-dashed border-border px-3.5 py-3 text-[11px] leading-5 text-muted-foreground">
                      {isIndex
                        ? '指数无主映射 ETF，可通过跟踪该指数的场内 ETF 执行。'
                        : '暂无主映射 ETF，该板块不能直接通过 ETF 执行。'}
                    </p>
                  )}
                </div>

                <div className="mt-5 border-t border-border pt-4">
                  <SectionTitle title="口径说明" />
                  <ul className="space-y-1.5">
                    {detail.definitions.map((item) => (
                      <li key={item.key} className="text-[11px] leading-5 text-muted-foreground">
                        <b className="font-medium text-foreground">{item.label}</b>：{item.note}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-[11px] leading-5 text-muted-foreground">
                    板块与指数估值均为成分股聚合结果，不构成个股推荐或买卖建议。
                  </p>
                </div>
              </>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}

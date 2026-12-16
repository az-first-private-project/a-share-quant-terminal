import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import type { CompassBudgetHistoryPoint } from '../../api/compass'
import { formatCap } from '../../lib/compass'

export default function BudgetHistory({ history }: { history: CompassBudgetHistoryPoint[] }) {
  if (!history || history.length < 2) {
    return (
      <div className="mt-6 rounded-xl border border-dashed border-border px-4 py-3.5 text-[11px] leading-5 text-muted-foreground">
        最近 30 个交易日的预算历史会在新规则运行后逐步积累。
      </div>
    )
  }

  const latest = history[history.length - 1]
  const values = history.map((point) => point.exec_cap)
  const min = Math.min(...values)
  const max = Math.max(...values)

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span>最近 {history.length} 个交易日执行预算</span>
        <span>
          最低 {min}% · 最高 {max}% · 最新{' '}
          <b className="font-mono text-foreground">{formatCap(latest.exec_cap)}</b>
        </span>
      </div>
      <div className="mt-2 h-[110px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={history} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="compass-budget-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-brass)" stopOpacity={0.25} />
                <stop offset="100%" stopColor="var(--color-brass)" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--color-grid)" strokeDasharray="2 4" vertical={false} />
            <XAxis dataKey="trade_date" hide />
            <YAxis domain={[0, 100]} hide />
            <Tooltip
              contentStyle={{
                background: 'var(--color-card)',
                border: '1px solid var(--color-border)',
                fontSize: 12,
              }}
              labelStyle={{ color: 'var(--color-muted-foreground)' }}
            />
            <Area
              type="monotone"
              dataKey="exec_cap"
              name="执行预算"
              stroke="var(--color-brass)"
              fill="url(#compass-budget-fill)"
              strokeWidth={1.5}
              dot={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

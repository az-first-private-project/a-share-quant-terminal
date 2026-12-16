import type { CompassBudget, CompassBudgetStep } from '../../api/compass'
import { budgetTone, formatBudgetDelta, waterfallWidth } from '../../lib/compass'
import { cn } from '../../lib/utils'

function barTone(step: CompassBudgetStep): string {
  if (step.kind === 'result') return 'bg-brass'
  if (step.kind === 'base') return 'bg-muted-foreground/30'
  return (step.delta ?? 0) > 0 ? 'bg-success/60' : 'bg-warning/60'
}

export default function BudgetWaterfall({ budget }: { budget: CompassBudget }) {
  const ceiling = budget.market_cap || 0
  const percent = ceiling > 0 ? Math.min(100, Math.max(0, (budget.exec_cap / ceiling) * 100)) : 0
  const steps = budget.breakdown ?? []

  if (steps.length === 0) {
    return (
      <p className="mt-6 text-[11px] text-muted-foreground">
        当前卡片未包含预算推导步骤（旧规则版本）。
      </p>
    )
  }

  return (
    <div className="mt-6">
      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
        <span>档位上限 <b className="font-mono text-foreground">{ceiling}%</b></span>
        <span>执行预算 <b className="font-mono text-foreground">{budget.exec_cap}%</b></span>
      </div>
      <div className="relative mt-2 h-2 rounded-full bg-muted" aria-label={`档位上限 ${ceiling}%，执行预算 ${budget.exec_cap}%`}>
        <div className="h-full rounded-full bg-brass/80" style={{ width: `${percent}%` }} />
        <div className="absolute -top-1 h-4 w-px bg-foreground" style={{ left: `${percent}%` }} />
      </div>

      <div className="mt-4">
        {steps.map((step) => {
          const width = waterfallWidth(
            step.kind === 'adjust' ? step.delta : step.pct,
            ceiling,
          )
          const value = step.kind === 'adjust'
            ? formatBudgetDelta(step.delta)
            : `${step.pct}%`
          return (
            <div
              key={step.key}
              className="grid grid-cols-[92px_1fr_56px] items-center gap-3 border-b border-dashed border-border/60 py-2"
            >
              <span className="text-[11px] text-muted-foreground">{step.key}</span>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div className={cn('h-full rounded-full', barTone(step))} style={{ width: `${width}%` }} />
              </div>
              <span
                className={cn(
                  'text-right font-mono text-[11px]',
                  step.kind === 'adjust' ? budgetTone(step.delta) : 'text-foreground',
                )}
              >
                {value}
              </span>
              <p className="col-span-3 pl-[104px] text-[11px] leading-5 text-muted-foreground">
                {step.note}
              </p>
            </div>
          )
        })}
      </div>
    </div>
  )
}

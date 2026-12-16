import { Fragment } from 'react'
import { ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { budgetTone, formatBudgetDelta } from '../../lib/compass'
import type { CompassBudgetStep, CompassToday } from '../../api/compass'
import { cn } from '../../lib/utils'

function findStep(steps: CompassBudgetStep[], key: string) {
  return steps.find((step) => step.key === key)
}

function DeltaChip({ step, label }: { step?: CompassBudgetStep; label: string }) {
  if (!step || !step.delta) return null
  return (
    <span className={cn('rounded-full border border-current/25 px-2 py-0.5 font-mono text-[11px]', budgetTone(step.delta))}>
      {label} {formatBudgetDelta(step.delta)}
    </span>
  )
}

interface Node {
  label: string
  value: string | number
  suffix?: string
  sub: string
  chips: ReactNode[]
}

export default function DecisionChain({ data }: { data: CompassToday }) {
  const steps = data.budget.breakdown ?? []
  const temperature = findStep(steps, '温度修正')
  const crowding = findStep(steps, '拥挤修正')
  const breadth = findStep(steps, '广度修正')
  const confidence = findStep(steps, '把握度修正')
  const maxPercentile = data.candidates.reduce<number | null>((current, cand) => {
    if (cand.sentiment_percentile === null || cand.sentiment_percentile === undefined) return current
    return current === null ? cand.sentiment_percentile : Math.max(current, cand.sentiment_percentile)
  }, null)

  const nodes: Node[] = [
    {
      label: '市场温度',
      value: data.temperature.score ?? '—',
      suffix: '/100',
      sub: data.temperature.band,
      chips: [<DeltaChip key="temp" step={temperature} label="温度" />],
    },
    {
      label: '市场状态',
      value: data.regime.label,
      sub: confidence?.note ?? '状态机输出',
      chips: [<DeltaChip key="conf" step={confidence} label="把握度" />],
    },
    {
      label: '板块结构',
      value: `${data.candidates.length} 个输出`,
      sub: maxPercentile === null ? '暂无可用情绪分位' : `最高情绪分位 ${maxPercentile}`,
      chips: [
        <DeltaChip key="crowd" step={crowding} label="拥挤" />,
        <DeltaChip key="breadth" step={breadth} label="广度" />,
      ],
    },
    {
      label: '执行预算',
      value: `${data.budget.exec_cap}%`,
      sub: `较昨日 ${formatBudgetDelta(data.budget.delta)}`,
      chips: [],
    },
  ]

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]">
      {nodes.map((node, index) => (
        <Fragment key={node.label}>
          <div className="inset px-4 py-3.5">
            <div className="text-[11px] tracking-[0.08em] text-muted-foreground">{node.label}</div>
            <div className="mt-1.5 flex items-baseline gap-1">
              <span className="font-mono text-[22px] leading-none">{node.value}</span>
              {node.suffix && <span className="text-[11px] text-muted-foreground">{node.suffix}</span>}
            </div>
            <div className="mt-1 text-[11px] leading-5 text-muted-foreground">{node.sub}</div>
            {node.chips.some(Boolean) && (
              <div className="mt-2 flex flex-wrap gap-1">{node.chips}</div>
            )}
          </div>
          {index < nodes.length - 1 && (
            <div className="hidden items-center justify-center xl:flex">
              <ArrowRight className="h-4 w-4 text-muted-foreground/60" />
            </div>
          )}
        </Fragment>
      ))}
    </div>
  )
}

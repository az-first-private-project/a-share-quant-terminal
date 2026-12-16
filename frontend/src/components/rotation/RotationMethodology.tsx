/**
 * 05 口径与风险（P0）
 * ===================
 * 只展示数据来源、窗口、缺失处理与免责声明；不输出买卖建议。
 */
import type { CompassCrowdingResponse } from '../../api/compass'
import type { MarketOverview } from '../../types/market'

export default function RotationMethodology({
  overview,
  crowding,
}: {
  overview?: MarketOverview
  crowding?: CompassCrowdingResponse
}) {
  const caveats = Array.from(new Set([
    ...(overview?.caveats ?? []),
    ...(crowding?.quality_warnings ?? []),
  ]))

  return (
    <details className="card p-4 sm:p-5">
      <summary className="cursor-pointer text-[13px] font-medium text-foreground">
        口径与风险
      </summary>
      <div className="mt-3 space-y-1.5 text-[11px] leading-relaxed text-muted-foreground">
        <p>
          · 市场状态与配置建议来自 <span className="font-mono">/market/overview</span>，
          数据截至 {overview?.meta.trade_date ?? '—'}；五态状态与温度只描述当前与过去，不预测涨跌。
        </p>
        <p>
          · 指数估值与拥挤度来自 <span className="font-mono">/compass/crowding</span>，
          数据截至 {crowding?.trade_date ?? '—'}；PE/PB/股息率分位窗口为 250 个交易日。
        </p>
        <p>· 缺失值一律显示“—”，不补 0；样本不足时不输出结论。</p>
        <p>· 指数估值由当前成分股聚合，历史分位使用当前成分回溯，存在幸存者偏差。</p>
        <p>· 拥挤度只由情绪、成交额占比、换手率与 20 日涨幅加权，不包含估值。</p>
        {caveats.map((item) => (
          <p key={item}>· {item}</p>
        ))}
        <p className="pt-1 font-medium text-foreground">
          {overview?.meta.disclaimer
            || '以上为基于历史数据的状态描述与估值位置展示，不构成投资建议，不预测涨跌。'}
        </p>
      </div>
    </details>
  )
}

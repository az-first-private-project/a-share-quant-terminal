/**
 * 05 市场状态 × 指数估值（P0）
 * =============================
 * 替换原「牛熊位置 × 估值」静态快照：
 *  - 市场状态 / 配置 / 温度来自 /market/overview；
 *  - 指数 PE/PB/股息率分位与拥挤度来自 /compass/crowding。
 * 前端不自行推算任何指标。
 */
import SectionHeader from '../SectionHeader'
import { useRotationCompass } from '../../hooks/useRotationCompass'
import BreadthKpis from './BreadthKpis'
import IndexValuationPanel from './IndexValuationPanel'
import RotationMethodology from './RotationMethodology'
import RrgPanel from './RrgPanel'
import SectorRotationPanel from './SectorRotationPanel'
import StateStrip from './StateStrip'

export default function RotationCompass() {
  const { overview, crowding, rrg, breadth, sectorRotation, indexItems } = useRotationCompass()

  return (
    <section className="space-y-4">
      <SectionHeader
        index="05"
        title="市场状态 × 指数估值"
        hint="五态状态、市场宽度、RRG 风格轮动、板块四相位与 6 个宽基估值；全部来自本地库"
      />
      <StateStrip
        overview={overview.data}
        isLoading={overview.isLoading}
        error={overview.error}
        onRetry={() => overview.refetch()}
      />
      <BreadthKpis
        breadth={breadth.data}
        isLoading={breadth.isLoading}
        error={breadth.error}
        onRetry={() => breadth.refetch()}
      />
      <RrgPanel
        rrg={rrg.data}
        isLoading={rrg.isLoading}
        error={rrg.error}
        onRetry={() => rrg.refetch()}
      />
      <IndexValuationPanel
        items={indexItems}
        tradeDate={crowding.data?.trade_date}
        isLoading={crowding.isLoading}
        error={crowding.error}
        onRetry={() => crowding.refetch()}
      />
      <SectorRotationPanel
        rotation={sectorRotation.data}
        isLoading={sectorRotation.isLoading}
        error={sectorRotation.error}
        onRetry={() => sectorRotation.refetch()}
      />
      <RotationMethodology overview={overview.data} crowding={crowding.data} />
    </section>
  )
}

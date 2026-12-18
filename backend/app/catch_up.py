"""日更错过自愈（P0-9）
======================
宿主机休眠、后端进程未运行时，APScheduler 内存作业在启动后只计算下一触发时间，
错过的 15:36 日更不会补跑（2026-11-02 整日缺数即此原因）。本模块在启动后对比
「已入库的最新交易日」与「最近完整交易日」：

  - 历史缺口日：先用 ``history_fast / valuation_fast / moneyflow_history`` 一次性
    覆盖整个缺口区间（历史口径，不依赖当日快照），再逐日重算
    ``index / sector / sector_agg / valuation / features / scores /
    sector_scores / index_crowding / temperature / report / algos / margin``，最后统一重算
    ``signal_perf``；
  - 缺口日就是今天且已收盘：直接走完整 ``run_daily_pipeline``（快照口径）。

并发安全：整个补跑持有 ``gfna:daily_pipeline`` advisory lock（与 15:36 定时任务同一
把锁），拿不到说明日更正在跑，直接跳过。所有写库都是 upsert / 覆盖式重算，
补跑可重复执行。
"""
from __future__ import annotations

import asyncio
from collections.abc import Mapping, Sequence
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import config
from app.core.constants import BENCHMARK_INDEX
from app.core.logging import get_logger
from app.core.status import TaskStatus
from app.db.models import (
    FactMarketDaily,
    FactSectorDaily,
    FactStockDaily,
    MarketIndex,
    MarketRegimeDaily,
    MarketTemperatureDaily,
    TradeCalendar,
)

logger = get_logger("catch_up")

_CN_TZ = ZoneInfo(config.TIMEZONE)
CATCH_UP_LOCK = "gfna:daily_pipeline"

# 缺口区间用历史口径一次补齐
RANGE_STEPS = ("history_fast", "valuation_fast", "moneyflow_history")
# 逐日重算（依赖当日行情/资金流已落库）
# margin 必须排在当日评分/日报之后：两融 T+1 披露，历史日补跑时能取到当日数据，
# 若先写会让 sector_scores/report 用到当天收盘后才披露的信息（未来函数）；
# 放在末尾既补齐漏跑日的数据行，又可供下一交易日的评分使用。
DAY_STEPS = (
    "index", "broad_indices", "style_indices", "sector", "sector_agg", "valuation",
    "features", "scores", "macro_rates", "market_factors", "sector_scores",
    "index_crowding",
    "temperature", "regime", "report", "algos", "margin",
)
# 全市场单日行数下限（约 5000+ 只；低于此值视为残缺日）
_MIN_DAILY_ROWS = 3000
# 残缺判定：不足上一交易日的 80%
_COMPLETENESS_RATIO = 0.8
# 板块日线单日行数下限：行业板块池 actionable 随市场在 45~54 间波动，
# 低于 30 才视为未采到。旧阈值 50 会把正常的 45 行日子永久判残、每次启动重复补数。
_MIN_SECTOR_ROWS = 30


# ============================================================
# 状态与计划（纯函数部分可离线单测）
# ============================================================

def plan_catch_up(
    *,
    last_completed: date | None,
    latest: date | None,
    open_days: list[date],
    latest_complete: bool = True,
    incomplete_days: Sequence[date] = (),
    max_days: int = config.CATCH_UP_MAX_DAYS,
) -> list[date]:
    """返回需要补跑的交易日（升序）。

    - ``latest`` 为库里最新行情日期，``open_days`` 是 (latest, last_completed]
      之间的开市日；
    - ``latest`` 本身残缺时一并重跑（流水线中途失败的情况）；
    - ``incomplete_days`` 是最近若干开市日里行数偏低的残日：只看 latest 会漏掉
      被后续完整日盖住的历史缺口（11-05 仅 280 行、11-06 完整后就不再补）；
    - 全库无行情（``latest is None``）不自动补：那是首次回补的事。
    """
    if last_completed is None or latest is None:
        return []
    days = {day for day in open_days if latest < day <= last_completed}
    if not latest_complete:
        days.add(latest)
    days.update(day for day in incomplete_days if day <= last_completed)
    ordered = sorted(days)
    if len(ordered) > max_days:
        logger.warning(
            "补跑缺口 %d 个交易日超过上限 %d，只补最近 %d 天（更早的用 pipeline_cli 回补）",
            len(ordered), max_days, max_days,
        )
        ordered = ordered[-max_days:]
    return ordered


def _today_cn() -> date:
    return datetime.now(_CN_TZ).date()


def _after_close() -> bool:
    now = datetime.now(_CN_TZ)
    return (now.hour, now.minute) >= (15, 30)


def find_incomplete_days(
    days: Sequence[date], counts: Mapping[date, int]
) -> list[date]:
    """在给定开市日（升序）里找出残缺日：行数低于绝对下限，或较前高缩水 20% 以上。

    基准取窗口内此前的最大行数，既避免把市场正常增减误判为残缺，也避免一天
    截断后把基准拉低、连带掩盖紧随其后的另一天。
    """
    incomplete: list[date] = []
    baseline = 0
    for day in days:
        rows = int(counts.get(day) or 0)
        if rows < _MIN_DAILY_ROWS or (
            baseline and rows < baseline * _COMPLETENESS_RATIO
        ):
            incomplete.append(day)
        baseline = max(baseline, rows)
    return incomplete


def stock_days_complete(
    days: Sequence[date], counts: Mapping[date, int]
) -> bool:
    """行情日线是否已完整（只用来决定是否还需要跑 history_fast）。

    下游数据集缺失、但行情已完整时，不应该再逐只重拉 5000+ 只股票历史，
    否则启动补缺会被 20–30 分钟的网络回补拖住。
    """
    return all(int(counts.get(day) or 0) >= _MIN_DAILY_ROWS for day in days)


def merge_downstream_gaps(
    days: Sequence[date],
    base_incomplete: Sequence[date],
    *,
    index_days: set[date],
    sector_counts: Mapping[date, int],
    factor_days: set[date],
    temperature_days: set[date],
    regime_days: set[date],
    min_sector_rows: int = _MIN_SECTOR_ROWS,
) -> list[date]:
    """把「行情完整但下游没跑」的日子并入残日列表。"""
    incomplete = set(base_incomplete)
    for day in days:
        if (
            day not in index_days
            or int(sector_counts.get(day) or 0) < min_sector_rows
            or day not in factor_days
            or day not in temperature_days
            or day not in regime_days
        ):
            incomplete.add(day)
    return sorted(incomplete)


async def _recent_incomplete_days(
    db: AsyncSession, upto: date, scan_days: int = config.CATCH_UP_SCAN_DAYS
) -> list[date]:
    days = list(
        (
            await db.execute(
                select(TradeCalendar.cal_date)
                .where(
                    TradeCalendar.is_open.is_(True),
                    TradeCalendar.cal_date <= upto,
                )
                .order_by(TradeCalendar.cal_date.desc())
                .limit(scan_days)
            )
        ).scalars()
    )
    if not days:
        return []
    days.sort()
    counts = dict(
        (
            await db.execute(
                select(FactStockDaily.trade_date, func.count())
                .where(FactStockDaily.trade_date.in_(days))
                .group_by(FactStockDaily.trade_date)
            )
        ).all()
    )
    # 下游数据集缺失同样视为残日：只看 stock_daily 会漏掉“行情已补、因子/温度/状态没跑”的日子
    index_days = set(
        (
            await db.execute(
                select(MarketIndex.trade_date).where(
                    MarketIndex.index_code == BENCHMARK_INDEX,
                    MarketIndex.trade_date.in_(days),
                )
            )
        ).scalars()
    )
    sector_counts = dict(
        (
            await db.execute(
                select(FactSectorDaily.trade_date, func.count())
                .where(FactSectorDaily.trade_date.in_(days))
                .group_by(FactSectorDaily.trade_date)
            )
        ).all()
    )
    factor_days = set(
        (
            await db.execute(
                select(FactMarketDaily.trade_date).where(FactMarketDaily.trade_date.in_(days))
            )
        ).scalars()
    )
    temperature_days = set(
        (
            await db.execute(
                select(MarketTemperatureDaily.trade_date).where(
                    MarketTemperatureDaily.trade_date.in_(days)
                )
            )
        ).scalars()
    )
    regime_days = set(
        (
            await db.execute(
                select(MarketRegimeDaily.trade_date).where(MarketRegimeDaily.trade_date.in_(days))
            )
        ).scalars()
    )
    return merge_downstream_gaps(
        days,
        find_incomplete_days(days, counts),
        index_days=index_days,
        sector_counts=sector_counts,
        factor_days=factor_days,
        temperature_days=temperature_days,
        regime_days=regime_days,
    )


async def _catch_up_state(db: AsyncSession) -> dict:
    latest = await db.scalar(select(func.max(FactStockDaily.trade_date)))
    cutoff = _today_cn() if _after_close() else _today_cn() - timedelta(days=1)
    last_completed = await db.scalar(
        select(func.max(TradeCalendar.cal_date)).where(
            TradeCalendar.is_open.is_(True),
            TradeCalendar.cal_date <= cutoff,
        )
    )
    open_days: list[date] = []
    if latest is not None and last_completed is not None:
        open_days = list(
            (
                await db.execute(
                    select(TradeCalendar.cal_date)
                    .where(
                        TradeCalendar.is_open.is_(True),
                        TradeCalendar.cal_date > latest,
                        TradeCalendar.cal_date <= last_completed,
                    )
                    .order_by(TradeCalendar.cal_date)
                )
            ).scalars()
        )
    incomplete_days = (
        await _recent_incomplete_days(db, last_completed)
        if last_completed is not None else []
    )
    return {
        "latest": latest,
        "last_completed": last_completed,
        "open_days": open_days,
        "latest_complete": latest not in incomplete_days if latest else True,
        "incomplete_days": incomplete_days,
    }


# ============================================================
# 执行
# ============================================================

async def _stock_days_complete(db: AsyncSession, days: Sequence[date]) -> bool:
    if not days:
        return True
    counts = dict(
        (
            await db.execute(
                select(FactStockDaily.trade_date, func.count())
                .where(FactStockDaily.trade_date.in_(list(days)))
                .group_by(FactStockDaily.trade_date)
            )
        ).all()
    )
    return stock_days_complete(days, counts)


def _today_pipeline_steps() -> tuple[str, ...]:
    """当日补跑步骤；与 DEFAULT_DAILY_STEPS 对齐，成分默认周更不强行每日跑。"""
    return (
        "calendar", "universe", "index", "broad_indices", "style_indices",
        "sector_snapshot", "sector",
        *(() if config.SECTOR_MEMBERS_WEEKLY else ("sector_members",)),
        "snapshot", "moneyflow",
        "sector_agg", "margin", "valuation", "features", "scores", "sector_scores",
        *(() if config.INDEX_MEMBERS_WEEKLY else ("index_members",)),
        "index_crowding",
        "macro_rates", "market_factors", "temperature", "regime", "report",
        "algos",
    )


async def _execute_catch_up(
    days: list[date],
    db: AsyncSession,
    *,
    today: date,
    snapshot_ok: bool,
    stock_complete: bool | None = None,
) -> dict:
    """按缺口逐日补跑；单步失败不中断后续（run_task 自身不抛异常）。

    ``stock_complete`` 允许测试直接注入“行情是否已完整”，避免纯顺序测试
    为了一个只读判断去构造数据库会话。
    """
    from app.pipeline import run_daily_pipeline, run_task

    results: dict[str, dict] = {}
    first, last = days[0], days[-1]

    if stock_complete is None:
        stock_complete = await _stock_days_complete(db, days)
    # 缺口仅为「今天且已收盘」时，走当日快照流水线即可补全行情/估值/资金流；
    # 区间回补会逐只股票重拉全市场历史（约 5000 次请求），单日缺口也要跑几十分钟。
    latest_day_only = len(days) == 1 and days[0] == today and snapshot_ok
    range_steps: tuple[str, ...] = ()
    if latest_day_only:
        logger.info("缺口仅为最新交易日，跳过逐股区间回补，走当日快照流水线")
    else:
        range_steps = (
            tuple(step for step in RANGE_STEPS if step != "history_fast")
            if stock_complete else RANGE_STEPS
        )
        if stock_complete:
            logger.info("行情日线已完整，跳过 history_fast 区间回补，直接补下游数据集")

    for step in range_steps:
        results[step] = await run_task(step, start=first, end=last, db=db)
        logger.info("补跑区间 %s~%s：%s → %s", first, last, step,
                    results[step].get("status"))

    for day in days:
        if day == today and snapshot_ok:
            summary = await run_daily_pipeline(
                day, db, steps=_today_pipeline_steps(),
                skip_if_fresh=config.CATCH_UP_SKIP_FRESH,
            )
            failed = [
                key for key, value in summary["steps"].items()
                if isinstance(value, dict) and value.get("status") == TaskStatus.FAILED
            ]
            partial = [
                key for key, value in summary["steps"].items()
                if isinstance(value, dict) and value.get("status") == TaskStatus.PARTIAL
            ]
            results[f"{day}:daily_pipeline"] = {
                "status": (
                    TaskStatus.PARTIAL.value if failed or partial
                    else TaskStatus.SUCCESS.value
                ),
                "failed": failed,
                "partial": partial,
            }
            continue
        for step in DAY_STEPS:
            outcome = await run_task(step, trade_date=day, db=db)
            results[f"{day}:{step}"] = outcome
            if outcome.get("status") in {TaskStatus.FAILED, TaskStatus.PARTIAL}:
                logger.warning(
                    "补跑 %s %s %s：%s", day, step, outcome.get("status"),
                    outcome.get("error") or outcome.get("quality_status") or "见任务详情",
                )

    # 前瞻统计依赖所有补跑日的选股结果，最后统一重算
    results["signal_perf"] = await run_task("signal_perf", trade_date=last, db=db)

    from app.quality.invariants import log_invariants
    await log_invariants(logger)

    failed_steps = [
        key for key, value in results.items()
        if isinstance(value, dict) and value.get("status") == TaskStatus.FAILED
    ]
    partial_steps = [
        key for key, value in results.items()
        if isinstance(value, dict) and value.get("status") == TaskStatus.PARTIAL
    ]
    return {
        "status": (
            TaskStatus.PARTIAL.value if failed_steps or partial_steps
            else TaskStatus.SUCCESS.value
        ),
        "days": [day.isoformat() for day in days],
        "failed": failed_steps,
        "partial": partial_steps,
    }


async def run_catch_up(db: AsyncSession | None = None) -> dict:
    """检查并补跑日更缺口。返回摘要；无缺口时只做两次只读查询。"""
    from app.db.session import AsyncSessionLocal
    from app.pipeline import advisory_unlock, try_advisory_lock

    if db is None:
        async with AsyncSessionLocal() as own_db:
            return await run_catch_up(own_db)

    state = await _catch_up_state(db)
    days = plan_catch_up(**state)
    summary = {
        "latest": state["latest"].isoformat() if state["latest"] else None,
        "last_completed": (
            state["last_completed"].isoformat() if state["last_completed"] else None
        ),
        "latest_complete": state["latest_complete"],
        "incomplete_days": [
            day.isoformat() for day in state.get("incomplete_days") or []
        ],
    }
    if not days:
        return {"status": "up_to_date", **summary}

    acquired = False
    try:
        acquired = await try_advisory_lock(db, CATCH_UP_LOCK)
        if not acquired:
            logger.info("日更正在其他实例运行，跳过启动补跑")
            return {"status": TaskStatus.SKIPPED.value, "reason": "lock_busy",
                    "days": [day.isoformat() for day in days], **summary}
        logger.info("启动补跑：%d 个交易日 %s", len(days), [d.isoformat() for d in days])
        result = await _execute_catch_up(
            days, db, today=_today_cn(), snapshot_ok=_after_close()
        )
        # 与 16:30 定时任务保持一致：当日补跑完成后运行观察候选（C1/C2/C3/C6）。
        # 四个策略已于 2026-11-28 并入正式启用集，候选池为空时该调用直接返回。
        if days == [_today_cn()] and _after_close():
            try:
                from app.worker import run_observation_algos
                observed = await run_observation_algos(db)
                if observed:
                    result["observations"] = len(observed)
            except Exception:                            # noqa: BLE001
                logger.exception("观察候选补跑失败（不影响主补跑）")
        return {**result, **summary}
    finally:
        if acquired:
            await advisory_unlock(db, CATCH_UP_LOCK)


async def run_catch_up_in_background(*, delay_sec: float | None = None) -> None:
    """lifespan 启动任务入口：延迟少许，异常只记日志，绝不影响服务启动。

    启动后先推进**当天**链路（数据缺就采当天 → 罗盘 → 推送），再补历史缺口。
    这样不需要等到 15:36/16:10 等固定时点，进程一起来就开始跑。
    """
    await asyncio.sleep(config.CATCH_UP_DELAY_SEC if delay_sec is None else delay_sec)
    summary: dict = {}
    try:
        from app.daily_chain import run_daily_chain

        # 1) 先跑当天串行链路：数据已新鲜时只补罗盘/推送，缺失时才采集
        try:
            startup_chain = await run_daily_chain(run_data=True, reason="startup")
            summary["daily_chain_startup"] = {
                key: startup_chain.get(key)
                for key in ("status", "trade_date", "failed_stage", "error")
            }
            logger.info("启动链路：%s", summary["daily_chain_startup"])
        except Exception:                           # noqa: BLE001
            logger.exception("启动链路失败（继续补跑历史缺口）")

        # 2) 再补历史缺口；当天已就绪时会自动只做必要步骤
        try:
            catch_up_summary = await run_catch_up()
            summary.update(catch_up_summary)
        except Exception:                           # noqa: BLE001
            logger.exception("历史缺口补跑失败（不影响已完成的当日链路）")

        # 3) 历史补跑可能补齐了数据，再恢复一次罗盘/推送（幂等）
        try:
            chain = await run_daily_chain(run_data=False, reason="catch_up")
            if chain.get("status") not in {"skipped", "blocked"}:
                summary["daily_chain_resume"] = {
                    key: chain.get(key)
                    for key in ("status", "trade_date", "failed_stage", "error")
                }
        except Exception:                           # noqa: BLE001
            logger.exception("补跑后链路恢复失败（不阻断服务）")
        logger.info("启动补跑结束：%s", summary)
    except asyncio.CancelledError:
        raise
    except Exception:                               # noqa: BLE001
        logger.exception("启动补跑失败（不阻断服务）")


__all__ = [
    "plan_catch_up", "find_incomplete_days", "run_catch_up",
    "run_catch_up_in_background", "RANGE_STEPS", "DAY_STEPS", "CATCH_UP_LOCK",
]

"""Pure unit tests - no database needed."""
from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo

from app.analytics import compute

UTC = timezone.utc


def row(service, outcome, wait, minutes, when):
    return {"service_name": service, "outcome": outcome, "wait_minutes": wait, "service_minutes": minutes, "completed_at": when}


def test_kpis_and_abandon_rate():
    rows = [
        row("Canteen", "served", 4, 2, datetime(2026, 10, 5, 12, 10, tzinfo=UTC)),
        row("Canteen", "served", 6, 4, datetime(2026, 10, 5, 12, 40, tzinfo=UTC)),
        row("Library", "left", 3, None, datetime(2026, 10, 5, 9, 0, tzinfo=UTC)),
        row("Library", "skipped", 5, None, datetime(2026, 10, 5, 9, 30, tzinfo=UTC)),
    ]
    out = compute(rows, UTC, 7, date(2026, 10, 6))
    k = out["kpis"]
    assert k["visits"] == 2 and k["total"] == 4
    assert k["avg_wait"] == 5 and k["avg_service"] == 3
    assert k["abandon_rate"] == 50
    assert k["peak_hour"] == "12:00-13:00"
    assert k["busiest_service"] == "Canteen"


def test_daily_buckets_cover_every_day_even_empty():
    out = compute([], UTC, 7, date(2026, 10, 6))
    assert len(out["daily"]) == 7
    assert out["daily"][-1]["date"] == "2026-10-06"
    assert all(d["served"] == 0 for d in out["daily"])
    assert out["kpis"]["peak_hour"] is None and out["kpis"]["abandon_rate"] == 0


def test_timezone_decides_the_local_day_and_hour():
    # 20:00 UTC on 5 Oct is 01:30 on 6 Oct in India
    rows = [row("Canteen", "served", 2, 2, datetime(2026, 10, 5, 20, 0, tzinfo=UTC))]
    out = compute(rows, ZoneInfo("Asia/Kolkata"), 3, date(2026, 10, 6))
    by_date = {d["date"]: d for d in out["daily"]}
    assert by_date["2026-10-06"]["served"] == 1 and by_date["2026-10-05"]["served"] == 0
    assert out["kpis"]["peak_hour"] == "01:00-02:00"


def test_per_service_sorted_by_visits():
    rows = [row("A", "served", 1, 1, datetime(2026, 10, 6, 10, 0, tzinfo=UTC))] + [
        row("B", "served", 1, 1, datetime(2026, 10, 6, 11, 0, tzinfo=UTC)) for _ in range(3)
    ]
    out = compute(rows, UTC, 3, date(2026, 10, 6))
    assert [s["service"] for s in out["per_service"]] == ["B", "A"]

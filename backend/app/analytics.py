"""Pure analytics maths (no database access) so it is easy to unit-test."""
from datetime import timedelta


def _avg(values):
    values = [v for v in values if v is not None]
    return round(sum(values) / len(values), 1) if values else 0


def compute(rows, tz, days, today):
    """
    rows : queue_history documents (need outcome, wait_minutes, service_minutes, completed_at (aware), service_name)
    tz   : tzinfo used to decide which local day / hour a visit belongs to
    today: local date of the last day to show
    """
    day_keys = [today - timedelta(days=i) for i in range(days - 1, -1, -1)]
    fmt = "%d %b" if days > 7 else "%a"
    daily = {d: {"date": d.isoformat(), "label": d.strftime(fmt), "served": 0, "abandoned": 0, "waits": []} for d in day_keys}
    hourly = {h: {"hour": h, "label": f"{h:02d}:00", "visits": 0, "waits": []} for h in range(24)}
    per_service = {}
    served_waits, served_minutes = [], []
    served = abandoned = 0

    for r in rows:
        local = r["completed_at"].astimezone(tz)
        outcome = r.get("outcome", "served")
        s = per_service.setdefault(r["service_name"], {"service": r["service_name"], "visits": 0, "abandoned": 0, "waits": [], "minutes": []})
        day = daily.get(local.date())
        if outcome == "served":
            served += 1
            served_waits.append(r.get("wait_minutes"))
            served_minutes.append(r.get("service_minutes"))
            s["visits"] += 1
            s["waits"].append(r.get("wait_minutes"))
            s["minutes"].append(r.get("service_minutes"))
            hourly[local.hour]["visits"] += 1
            hourly[local.hour]["waits"].append(r.get("wait_minutes"))
            if day:
                day["served"] += 1
                day["waits"].append(r.get("wait_minutes"))
        else:
            abandoned += 1
            s["abandoned"] += 1
            if day:
                day["abandoned"] += 1

    total = served + abandoned
    peak = max(hourly.values(), key=lambda h: h["visits"])
    busiest = max(per_service.values(), key=lambda s: s["visits"], default=None)

    return {
        "days": days,
        "kpis": {
            "visits": served,
            "total": total,
            "avg_wait": _avg(served_waits),
            "avg_service": _avg(served_minutes),
            "abandon_rate": round(100 * abandoned / total, 1) if total else 0,
            "peak_hour": f"{peak['hour']:02d}:00-{(peak['hour'] + 1) % 24:02d}:00" if peak["visits"] else None,
            "busiest_service": busiest["service"] if busiest and busiest["visits"] else None,
        },
        "daily": [{"date": d["date"], "label": d["label"], "served": d["served"], "abandoned": d["abandoned"], "avg_wait": _avg(d["waits"])} for d in daily.values()],
        "hourly": [{"hour": h["hour"], "label": h["label"], "visits": h["visits"], "avg_wait": _avg(h["waits"])} for h in hourly.values()],
        "per_service": sorted(
            [
                {
                    "service": s["service"], "visits": s["visits"], "avg_wait": _avg(s["waits"]), "avg_service": _avg(s["minutes"]),
                    "abandon_rate": round(100 * s["abandoned"] / (s["visits"] + s["abandoned"]), 1) if (s["visits"] + s["abandoned"]) else 0,
                }
                for s in per_service.values()
            ],
            key=lambda s: -s["visits"],
        ),
    }

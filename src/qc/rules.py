"""The six Westgard rules for control samples.

A control sample has a known value. z says how far a result lies away from it, counted in standard
deviations (SD). The rules follow https://www.westgard.com/mltirule.htm. How far back each rule looks
is a choice of this project, so that an old problem does not count forever.
"""
import pandas as pd


def same_side(values: list[float], limit: float) -> bool:
    """All values lie further away than the limit, and all of them on the same side."""
    return all(z > limit for z in values) or all(z < -limit for z in values)


# name: (values looked at together, number of recent runs that count, test)
RULES = {
    "1-2s": (1, 3, lambda z: abs(z[0]) > 2),  # only a warning
    "1-3s": (1, 3, lambda z: abs(z[0]) > 3),
    "2-2s": (2, 6, lambda z: same_side(z, 2)),
    "4-1s": (4, 12, lambda z: same_side(z, 1)),
    "10x": (10, 30, lambda z: same_side(z, 0)),
}


def evaluate_series(z_scores: list[float], runs: list[tuple[float, float]] = ()) -> dict:
    """Verdict for one control level, oldest result first.

    runs: lowest and highest result of all control levels measured together. Only R-4s needs it:
    in one run, one control lies above +2 SD and another one below -2 SD.
    """
    broken = []
    for name, (size, back, test) in RULES.items():
        recent = z_scores[-back:]
        if any(test(recent[i:i + size]) for i in range(len(recent) - size + 1)):
            broken.append(name)
    if any(low < -2 and high > 2 and abs(z) > 2 for z, (low, high) in list(zip(z_scores, runs))[-3:]):
        broken.append("R-4s")
    status = "PASS" if not broken else "WARNING" if broken == ["1-2s"] else "FAIL"
    return {"status": status, "rules": sorted(broken)}


def evaluate_qc_dataframe(df: pd.DataFrame, days: int = 30) -> pd.DataFrame:
    """Verdict for every combination of analyser, test and control level, from the last days."""
    recent = df[df["timestamp"] >= df["timestamp"].max() - pd.Timedelta(days=days)].sort_values("timestamp")
    run = recent.groupby(["instrument_id", "test_name", "timestamp"])["z_score"]
    recent = recent.assign(low=run.transform("min"), high=run.transform("max"))
    rows = []
    for (instrument, test, level), group in recent.groupby(["instrument_id", "test_name", "qc_level"]):
        z = group["z_score"].tolist()
        verdict = evaluate_series(z, list(zip(group["low"], group["high"])))
        rows.append({
            "instrument_id": instrument,
            "test_name": test,
            "qc_level": level,
            "status": verdict["status"],
            "rejection_rules": [rule for rule in verdict["rules"] if rule != "1-2s"],
            "latest_z": round(z[-1], 3),
            "mean_z_last_10": round(sum(z[-10:]) / len(z[-10:]), 3),
            "last_timestamp": group["timestamp"].iloc[-1].isoformat(),
        })
    return pd.DataFrame(rows)

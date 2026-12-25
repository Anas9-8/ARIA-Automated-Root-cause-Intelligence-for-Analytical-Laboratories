"""Writes the control results that the page shows, together with the verdicts of the Python rules.

Run: python -m data.synthetic.page_data   (writes dashboard/aria/data.json)
"""
import json
from pathlib import Path

from src.ingestion.loader import load_qc_data
from src.qc.rules import evaluate_qc_dataframe

RUNS = 30  # the last ten days, three runs a day


def build() -> dict:
    df = load_qc_data()
    verdicts = evaluate_qc_dataframe(df).set_index(["instrument_id", "test_name", "qc_level"])
    series = []
    for key, group in df.groupby(["instrument_id", "test_name", "qc_level"]):
        last, verdict = group.tail(RUNS), verdicts.loc[key]
        series.append({
            "i": key[0], "t": key[1], "l": key[2],
            "unit": last["unit"].iloc[0], "mean": float(last["target_mean"].iloc[0]), "sd": float(last["target_sd"].iloc[0]),
            "d": last["timestamp"].dt.strftime("%Y-%m-%dT%H:%M").tolist(),
            "z": last["z_score"].tolist(), "temp": last["lab_temp_c"].tolist(), "lot": last["reagent_lot"].tolist(),
            "py": {"status": verdict["status"], "rules": sorted(verdict["rejection_rules"])},
        })
    return {"runs": series}


if __name__ == "__main__":
    Path("dashboard/aria/data.json").write_text(json.dumps(build(), separators=(",", ":")), encoding="utf-8")

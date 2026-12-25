"""Creates one invented day of 400 sodium results and measures how well the patient average works.

Run: python -m data.synthetic.patient_day   (writes dashboard/aria/day.json)
"""
import json
from dataclasses import asdict
from pathlib import Path

import numpy as np

from src.qc.patient_mean import first_alarm, make_day, make_plan, measure

SHIFTS = [0, 0.5, 1, 1.5, 2, 3]
START = 100  # the analyser reads wrong from this patient on


def build() -> dict:
    plan = make_plan(np.random.default_rng(1))
    day = make_day(np.random.default_rng(7))
    alarms = []
    for shift in SHIFTS:
        shifted = day.copy()
        shifted[START:] = np.round(shifted[START:] + shift, 1)
        alarms.append(first_alarm(shifted, plan))
    return {"plan": asdict(plan), "start": START, "values": day.tolist(), "alarms": [[s, a] for s, a in zip(SHIFTS, alarms)],
            "measured": [measure(plan, np.random.default_rng(2), s) for s in SHIFTS]}


if __name__ == "__main__":
    Path("dashboard/aria/day.json").write_text(json.dumps(build()), encoding="utf-8")

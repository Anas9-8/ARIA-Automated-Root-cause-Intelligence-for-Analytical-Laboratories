"""Watches the patients' own results between two control samples.

A control sample is measured only a few times a day. If the analyser drifts in between, nobody
notices until the next control. The average of many patients, however, hardly moves on a normal
day. If it does move, the analyser is probably the reason. Laboratories call this
"patient-based real-time quality control" (PBRTQC). It complements the control samples and never
replaces them.
"""
from dataclasses import dataclass

import numpy as np


@dataclass(frozen=True)
class Plan:
    """All settings of the check. They have to be worked out for every test and every laboratory."""
    target: float    # average of the patients on normal days
    limit: float     # allowed distance of the moving average from the target
    window: int = 50 # number of patients in the average
    low: float = 125 # results outside low..high are left out, so one very ill patient cannot trigger an alarm
    high: float = 155


def moving_average(values, plan: Plan) -> list[float | None]:
    """Average of the last `window` accepted results after every patient. None until there are enough."""
    accepted, averages = [], []
    for value in values:
        if plan.low <= value <= plan.high:
            accepted.append(value)
        recent = accepted[-plan.window:]
        averages.append(sum(recent) / plan.window if len(recent) == plan.window else None)
    return averages


def first_alarm(values, plan: Plan) -> int | None:
    """Position of the first patient at which the average leaves the allowed range."""
    for i, average in enumerate(moving_average(values, plan)):
        if average is not None and abs(average - plan.target) > plan.limit:
            return i
    return None


def make_day(rng: np.random.Generator, patients: int = 400) -> np.ndarray:
    """One invented day of sodium results in mmol/L: mostly healthy values, some ill patients."""
    ill = rng.random(patients) < 0.08
    return np.round(np.where(ill, rng.normal(133, 6, patients), rng.normal(140, 2.6, patients)), 1)


def make_plan(rng: np.random.Generator, days: int = 400, false_alarm_days: float = 0.01, window: int = 50) -> Plan:
    """Learns target and limit from normal days: at most `false_alarm_days` of them may raise an alarm."""
    normal = [make_day(rng) for _ in range(days)]
    start = Plan(target=0, limit=0, window=window)
    kept = np.concatenate(normal)
    target = float(kept[(kept >= start.low) & (kept <= start.high)].mean())
    worst = [max(abs(a - target) for a in moving_average(day, start) if a is not None) for day in normal]
    return Plan(target=round(target, 2), limit=round(float(np.quantile(worst, 1 - false_alarm_days)), 2), window=window)


def measure(plan: Plan, rng: np.random.Generator, shift: float, days: int = 400, start: int = 100) -> dict:
    """How well does the check work? The analyser reads wrong by `shift` from patient `start` on."""
    waits, missed, early = [], 0, 0
    for _ in range(days):
        day = make_day(rng)
        day[start:] = np.round(day[start:] + shift, 1)
        alarm = first_alarm(day, plan)
        if alarm is None:
            missed += 1
        elif alarm < start:
            early += 1
        else:
            waits.append(alarm - start + 1)
    return {"shift": shift, "days": days, "found": len(waits), "missed": missed, "early": early,
            "patients_until_alarm": int(np.median(waits)) if waits else None}

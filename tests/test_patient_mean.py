"""The patient average must stay quiet on normal days and notice a wrong analyser."""
import json
from pathlib import Path

import numpy as np
import pytest

from data.synthetic.patient_day import build
from src.qc.patient_mean import Plan, first_alarm, make_day, make_plan, measure, moving_average

SMALL = Plan(target=140, limit=1, window=3)


def test_average_needs_enough_patients_and_ignores_extreme_results():
    assert moving_average([139, 140, 200, 141, 142], SMALL) == [None, None, None, 140, 141]


def test_alarm_only_outside_the_limit():
    assert first_alarm([140, 141, 142], SMALL) is None      # average 141: exactly at the limit
    assert first_alarm([140, 141, 142, 143], SMALL) == 3    # average 142
    assert first_alarm([], SMALL) is None


def test_quiet_on_normal_days_and_faster_for_bigger_errors():
    plan = make_plan(np.random.default_rng(1), days=200)
    normal, small, big = (measure(plan, np.random.default_rng(2), s, days=100) for s in (0, 1.5, 3))
    assert normal["found"] + normal["early"] <= 5
    assert small["found"] > 85 and big["found"] > 90
    assert big["patients_until_alarm"] < small["patients_until_alarm"]


def test_one_very_ill_patient_raises_no_alarm():
    plan = make_plan(np.random.default_rng(1), days=200)
    day = make_day(np.random.default_rng(7))
    day[200] = 105
    assert first_alarm(day, plan) is None


def test_dashboard_file_is_up_to_date():
    saved = json.loads(Path("dashboard/aria/day.json").read_text(encoding="utf-8"))
    fresh = build()
    assert saved["plan"] == fresh["plan"] and saved["alarms"] == fresh["alarms"] and saved["values"] == pytest.approx(fresh["values"])


def test_web_service():
    from fastapi.testclient import TestClient
    from src.api.main import app
    body = {"values": [140, 141, 142, 143], "target": 140, "limit": 1, "window": 3, "low": 125, "high": 155}
    client = TestClient(app)
    assert client.post("/qc/patients", json=body).json()["alarm_at"] == 3
    assert client.post("/qc/patients", json={**body, "limit": 0}).status_code == 422

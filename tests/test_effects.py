"""The comparison must find what the generator built in, and admit what it cannot show."""
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from src.api.main import app
from src.effects import compare_conditions
from src.ingestion.loader import load_qc_data
from src.mcp.server import call_tool, read_resource
from src.qc.rules import evaluate_qc_dataframe

client = TestClient(app)


def test_warm_rooms_and_later_lots_read_lower():
    result = compare_conditions(load_qc_data())
    temp = {g["group"]: g["mean_z"] for g in result["lab_temp_c"]}
    lot = {g["group"]: g["mean_z"] for g in result["reagent_lot"]}
    assert temp[">25"] < temp["24–25"] < temp["23–24"] < temp["22–23"]
    assert lot["-03"] < lot["-02"] < lot["-01"]


def test_calibration_is_reported_as_not_testable():
    assert compare_conditions(load_qc_data())["not_testable"] == ["hours_since_cal"]


def test_dashboard_data_matches_python_verdicts():
    data = json.loads(Path("dashboard/aria/data.json").read_text(encoding="utf-8"))
    python = evaluate_qc_dataframe(load_qc_data()).set_index(["instrument_id", "test_name", "qc_level"])
    assert len(data["runs"]) == len(python) == 72
    for run in data["runs"]:
        row = python.loc[(run["i"], run["t"], run["l"])]
        assert (run["py"]["status"], run["py"]["rules"]) == (row["status"], sorted(row["rejection_rules"]))


@pytest.mark.parametrize("values,status", [([0, 0.5], "PASS"), ([0, 2.5], "WARNING"), ([1.1, 1.2, 1.3, 1.4], "FAIL")])
def test_check_own_values(values, status):
    assert client.post("/qc/check", json={"z_scores": values}).json()["status"] == status


@pytest.mark.parametrize("values", [[], ["x"], [0] * 201])
def test_check_rejects_bad_input(values):
    assert client.post("/qc/check", json={"z_scores": values}).status_code == 422


def test_export_and_filters():
    assert client.get("/export.csv").text.count("\n") == 73
    assert len(client.get("/qc/status", params={"instrument": "COBAS-C311-01"}).json()) == 24
    assert client.get("/qc/status", params={"instrument": "unknown"}).json() == []


@pytest.mark.asyncio
async def test_mcp_tools_answer():
    assert len(json.loads((await call_tool("get_qc_failures", {}))[0].text)) == 19
    assert "not found" in (await call_tool("get_instrument_status", {"instrument_id": "X"}))[0].text
    assert "lab_temp_c" in await read_resource("lab://conditions")

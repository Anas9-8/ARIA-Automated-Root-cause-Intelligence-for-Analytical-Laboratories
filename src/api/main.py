"""ARIA's web service: the dashboard and a small JSON API."""
from functools import lru_cache
from pathlib import Path
from typing import Optional

import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.responses import RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from src.effects import compare_conditions
from src.ingestion.loader import get_summary, load_qc_data
from src.qc.rules import evaluate_qc_dataframe, evaluate_series

DASHBOARD = Path(__file__).resolve().parents[2] / "dashboard"
app = FastAPI(title="ARIA API", description="Quality control checks for laboratory analysers", version="2.0.0")


@lru_cache
def get_data() -> pd.DataFrame:
    return load_qc_data()


@lru_cache
def get_status() -> pd.DataFrame:
    return evaluate_qc_dataframe(get_data())


@app.get("/", include_in_schema=False)
def dashboard():
    return RedirectResponse("/aria/")


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/summary")
def summary():
    return get_summary(get_data())


@app.get("/qc/status")
def qc_status(instrument: Optional[str] = None, test: Optional[str] = None):
    """Verdict for every combination of analyser, test and control level."""
    result = get_status()
    if instrument:
        result = result[result["instrument_id"] == instrument]
    if test:
        result = result[result["test_name"] == test]
    return result.to_dict(orient="records")


@app.get("/qc/failures")
def qc_failures():
    result = get_status()
    return result[result["status"] == "FAIL"].to_dict(orient="records")


class Series(BaseModel):
    z_scores: list[float] = Field(min_length=1, max_length=200, description="Deviations in SD, oldest first")


@app.post("/qc/check")
def qc_check(series: Series):
    """Check your own values with the six Westgard rules."""
    return evaluate_series(pd.Series(series.z_scores))


@app.get("/effects")
def effects():
    """Average deviation per room temperature, reagent lot and calibration age."""
    return compare_conditions(get_data())


@app.get("/export.csv")
def export_csv():
    if get_status().empty:
        raise HTTPException(status_code=404, detail="No data")
    return Response(get_status().to_csv(index=False), media_type="text/csv",
                    headers={"Content-Disposition": 'attachment; filename="aria_qc_status.csv"'})


app.mount("/aria", StaticFiles(directory=DASHBOARD / "aria", html=True), name="aria")
app.mount("/assets", StaticFiles(directory=DASHBOARD / "assets"), name="assets")

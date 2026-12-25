"""Loads the control results from a CSV file."""
from pathlib import Path

import pandas as pd

REQUIRED = ["instrument_id", "test_name", "qc_level", "reagent_lot", "z_score"]


def load_qc_data(path: str = "data/synthetic/qc_data.csv") -> pd.DataFrame:
    """One row per control result, oldest first. Rows without a value for the rules are left out."""
    if not Path(path).exists():
        raise FileNotFoundError(f"Data file not found: {path}. 'make data' creates it.")
    df = pd.read_csv(path, parse_dates=["timestamp"])
    return df.dropna(subset=REQUIRED).sort_values("timestamp").reset_index(drop=True)


def get_summary(df: pd.DataFrame) -> dict:
    """A few numbers about the loaded data."""
    return {
        "total_records": len(df),
        "from": df["timestamp"].min().date().isoformat(),
        "to": df["timestamp"].max().date().isoformat(),
        "instruments": df["instrument_id"].nunique(),
        "tests": df["test_name"].nunique(),
        "reagent_lots": df["reagent_lot"].nunique(),
    }

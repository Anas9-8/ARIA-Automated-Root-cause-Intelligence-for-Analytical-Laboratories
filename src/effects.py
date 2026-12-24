"""Compares groups of measurements: do warm rooms or certain reagent lots read lower?

This is a plain comparison of averages. It shows a pattern in the data, it does not prove a cause.
"""
import pandas as pd

TEMP_EDGES = [0, 20, 21, 22, 23, 24, 25, 40]
TEMP_LABELS = ["≤20", "20–21", "21–22", "22–23", "23–24", "24–25", ">25"]
CAL_EDGES = [0, 24, 36, 72]
CAL_LABELS = ["up to 24 h", "24–36 h", "over 36 h"]


def _groups(df: pd.DataFrame, key: pd.Series) -> list[dict]:
    stats = df.groupby(key, observed=True)["z_score"].agg(["mean", "count"])
    return [{"group": str(name), "mean_z": round(row["mean"], 3), "n": int(row["count"])} for name, row in stats.iterrows()]


def compare_conditions(df: pd.DataFrame) -> dict:
    """Average deviation (in SD) per room temperature, reagent lot and calibration age."""
    calibration = _groups(df, pd.cut(df["hours_since_cal"], CAL_EDGES, labels=CAL_LABELS))
    return {
        "lab_temp_c": _groups(df, pd.cut(df["lab_temp_c"], TEMP_EDGES, labels=TEMP_LABELS)),
        "reagent_lot": _groups(df, df["reagent_lot"].str[-3:]),
        "hours_since_cal": calibration,
        # One single group cannot be compared with anything
        "not_testable": ["hours_since_cal"] if len(calibration) < 2 else [],
    }

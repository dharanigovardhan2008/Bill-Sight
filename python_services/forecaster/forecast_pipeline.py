"""
BillSight ML Forecasting & Explainability Pipeline (Prophet + XGBoost + SHAP)
-----------------------------------------------------------------------------
Where it runs:
  - Scheduled Python worker (Railway / Render / Fly.io cron or GitHub Actions)
    running daily or every 6 hours, writing forecast_runs back to Supabase.

Key rules enforced:
  - If history < 14 days: use Simple Daily Average baseline and flag limited history.
  - If history >= 14 days: compare Simple Baseline, Prophet, and XGBoost via
    rolling time-based split (no random shuffling!) and log MAE/MAPE.
  - Compute SHAP values for XGBoost strictly as model attribution (never as
    physical cause).
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any
import numpy as np
import pandas as pd
import requests
from sklearn.metrics import mean_absolute_error, mean_absolute_percentage_error
from xgboost import XGBRegressor
import shap

try:
    from prophet import Prophet
except ImportError:
    Prophet = None


@dataclass
class ModelEval:
    name: str
    mae_kwh: float
    mape_pct: float


def fetch_open_meteo_daily(latitude: float, longitude: float) -> pd.DataFrame:
    url = "https://api.open-meteo.com/v1/forecast"
    params = {
        "latitude": latitude,
        "longitude": longitude,
        "daily": "temperature_2m_max,temperature_2m_mean,relative_humidity_2m_mean",
        "timezone": "Asia/Kolkata",
        "past_days": 30,
        "forecast_days": 16,
    }
    resp = requests.get(url, params=params, timeout=10)
    resp.raise_for_status()
    daily = resp.json()["daily"]
    return pd.DataFrame(
        {
            "ds": pd.to_datetime(daily["time"]),
            "temp_max": daily["temperature_2m_max"],
            "temp_mean": daily["temperature_2m_mean"],
            "humidity": daily["relative_humidity_2m_mean"],
        }
    )


def run_forecast_pipeline(daily_kwh_df: pd.DataFrame, weather_df: pd.DataFrame) -> dict[str, Any]:
    """
    daily_kwh_df columns: ['ds', 'y'] where ds is Asia/Kolkata date and y is total monitored kWh.
    """
    df = daily_kwh_df.sort_values("ds").merge(weather_df, on="ds", how="left").ffill().bfill()

    if len(df) < 14:
        avg_kwh = float(df["y"].mean()) if len(df) > 0 else 0.0
        return {
            "method": "baseline_daily_avg",
            "limited_history_notice": f"Only {len(df)} days of data available (14+ needed for Prophet/XGBoost).",
            "daily_forecast_kwh": round(avg_kwh, 2),
            "comparisons": [{"model": "Simple Daily Average", "mae_kwh": None, "mape_pct": None}],
            "shap_factors": [],
        }

    # Time-based train/test split (last 25% of days held out)
    split_idx = max(10, int(len(df) * 0.75))
    train = df.iloc[:split_idx].copy()
    test = df.iloc[split_idx:].copy()

    # 1. Baseline
    baseline_pred = np.full(len(test), train["y"].mean())
    baseline_mae = float(mean_absolute_error(test["y"], baseline_pred))
    baseline_mape = float(mean_absolute_percentage_error(test["y"], baseline_pred) * 100)

    comparisons = [ModelEval("Simple Daily Average", round(baseline_mae, 2), round(baseline_mape, 1))]

    # 2. Prophet
    if Prophet is not None:
        m = Prophet(daily_seasonality=False, weekly_seasonality=True)
        m.add_regressor("temp_mean")
        m.fit(train[["ds", "y", "temp_mean"]])
        prophet_pred = m.predict(test[["ds", "temp_mean"]])["yhat"].values
        comparisons.append(
            ModelEval(
                "Prophet",
                round(float(mean_absolute_error(test["y"], prophet_pred)), 2),
                round(float(mean_absolute_percentage_error(test["y"], prophet_pred) * 100), 1),
            )
        )

    # 3. XGBoost + SHAP
    for frame in (df, train, test):
        frame["dow"] = frame["ds"].dt.dayofweek
        frame["is_weekend"] = (frame["dow"] >= 5).astype(int)

    feature_cols = ["temp_mean", "temp_max", "humidity", "dow", "is_weekend"]
    xgb = XGBRegressor(n_estimators=80, max_depth=3, learning_rate=0.08, random_state=42)
    xgb.fit(train[feature_cols], train["y"])
    xgb_pred = xgb.predict(test[feature_cols])
    comparisons.append(
        ModelEval(
            "XGBoost",
            round(float(mean_absolute_error(test["y"], xgb_pred)), 2),
            round(float(mean_absolute_percentage_error(test["y"], xgb_pred) * 100), 1),
        )
    )

    explainer = shap.TreeExplainer(xgb)
    shap_vals = explainer.shap_values(df[feature_cols].tail(7))
    mean_shap = np.mean(shap_vals, axis=0)
    shap_factors = [
        {"feature": col, "impact_kwh": round(float(val), 2)}
        for col, val in zip(feature_cols, mean_shap)
    ]

    best = min(comparisons, key=lambda c: c.mae_kwh)
    return {
        "method": "ml_ensemble",
        "selected_model": best.name,
        "comparisons": [vars(c) for c in comparisons],
        "shap_factors": shap_factors,
        "shap_disclaimer": "SHAP explains XGBoost model predictions, not proven physical causation.",
    }

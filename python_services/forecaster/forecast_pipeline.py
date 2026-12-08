"""
BillSight ML Forecasting & Explainability Pipeline
--------------------------------------------------
Supports both scheduled cloud execution and Vercel Python serverless execution
within Vercel's 500 MB bundle limit (using CPU-only XGBoost native TreeSHAP).

Key rules enforced:
  - If history < 14 days: use Simple Daily Average baseline and flag limited history.
  - If history >= 14 days: compare Simple Baseline, Seasonal Weather OLS (or Prophet if installed),
    and XGBoost via rolling time-based split (no random shuffling!) and log MAE/MAPE.
  - Compute SHAP values for XGBoost strictly as model attribution (never as physical cause).
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any
import numpy as np
import pandas as pd
import requests
import xgboost as xgb_lib
from xgboost import XGBRegressor

try:
    from prophet import Prophet
except ImportError:
    Prophet = None

try:
    import shap
except ImportError:
    shap = None


@dataclass
class ModelEval:
    name: str
    mae_kwh: float
    mape_pct: float


def _mae(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    return float(np.mean(np.abs(y_true - y_pred)))


def _mape_pct(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    denom = np.maximum(np.abs(y_true), 1e-6)
    return float(np.mean(np.abs((y_true - y_pred) / denom)) * 100.0)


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


def _fit_predict_seasonal_ols(train: pd.DataFrame, test: pd.DataFrame) -> np.ndarray:
    """Lightweight weekday + temperature seasonal linear regression benchmark."""
    def _design(frame: pd.DataFrame) -> np.ndarray:
        dow = frame["ds"].dt.dayofweek.to_numpy(dtype=float)
        return np.column_stack(
            [
                np.ones(len(frame)),
                frame["temp_mean"].to_numpy(dtype=float),
                np.sin(2.0 * np.pi * dow / 7.0),
                np.cos(2.0 * np.pi * dow / 7.0),
            ]
        )

    x_train = _design(train)
    y_train = train["y"].to_numpy(dtype=float)
    coef, *_ = np.linalg.lstsq(x_train, y_train, rcond=None)
    return _design(test) @ coef


def run_forecast_pipeline(daily_kwh_df: pd.DataFrame, weather_df: pd.DataFrame) -> dict[str, Any]:
    """
    daily_kwh_df columns: ['ds', 'y'] where ds is Asia/Kolkata date and y is total monitored kWh.
    """
    df = daily_kwh_df.sort_values("ds").merge(weather_df, on="ds", how="left").ffill().bfill()

    if len(df) < 14:
        avg_kwh = float(df["y"].mean()) if len(df) > 0 else 0.0
        return {
            "method": "baseline_daily_avg",
            "limited_history_notice": f"Only {len(df)} days of data available (14+ needed for ML models).",
            "daily_forecast_kwh": round(avg_kwh, 2),
            "comparisons": [{"model": "Simple Daily Average", "mae_kwh": None, "mape_pct": None}],
            "shap_factors": [],
        }

    # Time-based train/test split (last 25% of days held out)
    split_idx = max(10, int(len(df) * 0.75))
    train = df.iloc[:split_idx].copy()
    test = df.iloc[split_idx:].copy()
    y_test = test["y"].to_numpy(dtype=float)

    # 1. Baseline
    baseline_pred = np.full(len(test), train["y"].mean())
    comparisons = [
        ModelEval(
            "Simple Daily Average",
            round(_mae(y_test, baseline_pred), 2),
            round(_mape_pct(y_test, baseline_pred), 1),
        )
    ]

    # 2. Prophet (if installed) or lightweight Seasonal Weather Regression
    if Prophet is not None:
        m = Prophet(daily_seasonality=False, weekly_seasonality=True)
        m.add_regressor("temp_mean")
        m.fit(train[["ds", "y", "temp_mean"]])
        prophet_pred = m.predict(test[["ds", "temp_mean"]])["yhat"].to_numpy(dtype=float)
        comparisons.append(
            ModelEval(
                "Prophet",
                round(_mae(y_test, prophet_pred), 2),
                round(_mape_pct(y_test, prophet_pred), 1),
            )
        )
    else:
        ols_pred = _fit_predict_seasonal_ols(train, test)
        comparisons.append(
            ModelEval(
                "Seasonal Weather Regression",
                round(_mae(y_test, ols_pred), 2),
                round(_mape_pct(y_test, ols_pred), 1),
            )
        )

    # 3. XGBoost + TreeSHAP (uses native XGBoost pred_contribs when shap package is omitted)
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
            round(_mae(y_test, xgb_pred), 2),
            round(_mape_pct(y_test, xgb_pred), 1),
        )
    )

    recent_features = df[feature_cols].tail(7)
    if shap is not None:
        explainer = shap.TreeExplainer(xgb)
        shap_vals = explainer.shap_values(recent_features)
        mean_shap = np.mean(shap_vals, axis=0)
    else:
        dmatrix = xgb_lib.DMatrix(recent_features)
        contribs = xgb.get_booster().predict(dmatrix, pred_contribs=True)
        mean_shap = np.mean(contribs[:, :-1], axis=0)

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

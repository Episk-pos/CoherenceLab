"""
Autocorrelation Test

Measures correlation of the data with itself at various time lags.
For truly random data, autocorrelation should be near zero for all non-zero lags.

This test is useful for detecting patterns or periodicities in the entropy stream.
"""

import numpy as np
from typing import Dict, Any, List


def autocorrelation_test(data: bytes, max_lag: int = 100) -> Dict[str, Any]:
    """
    Compute autocorrelation for various lags.

    Args:
        data: Raw byte data
        max_lag: Maximum lag to test (default 100)

    Returns:
        Dictionary with autocorrelation results
    """
    # Convert to binary array
    bits = np.unpackbits(np.frombuffer(data, dtype=np.uint8))
    n = len(bits)

    if n == 0:
        return {"error": "No data"}

    # Limit max_lag to reasonable value
    max_lag = min(max_lag, n // 2)

    if max_lag < 1:
        return {"error": "Insufficient data for autocorrelation"}

    # Convert bits to -1, +1 for easier calculation
    signal = bits.astype(float) * 2 - 1

    # Normalize (subtract mean)
    signal = signal - np.mean(signal)

    # Compute autocorrelation for each lag
    autocorr_values = []
    lags = []

    for lag in range(1, max_lag + 1):
        # Correlation coefficient for this lag
        corr = np.corrcoef(signal[:-lag], signal[lag:])[0, 1]

        if not np.isnan(corr):
            autocorr_values.append(float(corr))
            lags.append(lag)

    if len(autocorr_values) == 0:
        return {"error": "Could not compute autocorrelation"}

    # Calculate statistics
    abs_autocorr = np.abs(autocorr_values)
    max_autocorr = float(np.max(abs_autocorr))
    mean_autocorr = float(np.mean(abs_autocorr))

    # For random data, we expect autocorrelation to be close to 0
    # A threshold of 0.1 is reasonable for max absolute autocorrelation
    passed = max_autocorr < 0.1

    return {
        "pass": passed,
        "max_autocorr": max_autocorr,
        "mean_autocorr": mean_autocorr,
        "lags_tested": len(lags),
        "max_lag": max_lag,
        "autocorr_values": autocorr_values[:20],  # Return first 20 for visualization
    }

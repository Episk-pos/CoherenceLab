"""
Cross-Correlation (Coherence) Test

Measures correlation between entropy streams from different devices
over a shared time window.

This is one of the key tests for CoherenceLab - detecting patterns of
coherence across spatially distributed devices.

For independent random sources, cross-correlation should be near zero.
Significant correlation may indicate:
1. Compromised entropy sources
2. Shared environmental factors
3. Potential coherence phenomena (the interesting case!)
"""

import numpy as np
from typing import Dict, Any, Tuple


def normalize_signal(bits: np.ndarray) -> np.ndarray:
    """
    Convert binary signal to normalized form.

    Args:
        bits: Binary array (0s and 1s)

    Returns:
        Normalized signal (mean=0, std=1)
    """
    # Convert to -1, +1
    signal = bits.astype(float) * 2 - 1

    # Normalize
    mean = np.mean(signal)
    std = np.std(signal)

    if std == 0:
        return signal - mean

    return (signal - mean) / std


def cross_correlation_test(
    data1: bytes,
    data2: bytes,
    max_lag: int = 100
) -> Dict[str, Any]:
    """
    Compute cross-correlation between two entropy streams.

    Args:
        data1: Entropy data from device 1
        data2: Entropy data from device 2
        max_lag: Maximum time lag to test

    Returns:
        Dictionary with cross-correlation results
    """
    # Convert to binary arrays
    bits1 = np.unpackbits(np.frombuffer(data1, dtype=np.uint8))
    bits2 = np.unpackbits(np.frombuffer(data2, dtype=np.uint8))

    n1, n2 = len(bits1), len(bits2)

    if n1 == 0 or n2 == 0:
        return {"error": "Insufficient data"}

    # Use minimum length
    n = min(n1, n2)
    bits1 = bits1[:n]
    bits2 = bits2[:n]

    # Normalize signals
    signal1 = normalize_signal(bits1)
    signal2 = normalize_signal(bits2)

    # Compute zero-lag correlation
    zero_lag_corr = float(np.corrcoef(signal1, signal2)[0, 1])

    # Compute cross-correlation for various lags
    max_lag = min(max_lag, n // 2)
    correlations = []
    lags = list(range(-max_lag, max_lag + 1))

    for lag in lags:
        if lag == 0:
            corr = zero_lag_corr
        elif lag > 0:
            # signal2 shifted forward
            if n - lag < 10:
                continue
            corr = float(np.corrcoef(signal1[:-lag], signal2[lag:])[0, 1])
        else:
            # signal2 shifted backward (lag < 0)
            lag_abs = abs(lag)
            if n - lag_abs < 10:
                continue
            corr = float(np.corrcoef(signal1[lag_abs:], signal2[:-lag_abs])[0, 1])

        if not np.isnan(corr):
            correlations.append(corr)

    if len(correlations) == 0:
        return {"error": "Could not compute cross-correlation"}

    # Statistics
    abs_correlations = np.abs(correlations)
    max_corr = float(np.max(abs_correlations))
    mean_corr = float(np.mean(abs_correlations))

    # For independent random sources, expect correlation near 0
    # Threshold: max absolute correlation < 0.1
    passed = max_corr < 0.1

    # Determine which lag had max correlation
    max_corr_idx = int(np.argmax(abs_correlations))
    max_corr_lag = lags[max_corr_idx] if max_corr_idx < len(lags) else 0

    return {
        "pass": passed,
        "zero_lag_correlation": zero_lag_corr,
        "max_correlation": max_corr,
        "max_correlation_lag": max_corr_lag,
        "mean_correlation": mean_corr,
        "lags_tested": len(correlations),
        "total_bits_compared": int(n),
    }

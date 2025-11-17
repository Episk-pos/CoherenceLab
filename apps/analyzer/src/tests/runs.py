"""
Runs Test

Tests whether the number of runs (sequences of identical bits) is as expected
for a random sequence.

A run is an uninterrupted sequence of identical bits.
For random data, the number of runs should be approximately n/2.

Reference: NIST SP 800-22 Section 2.3
"""

import numpy as np
from scipy.stats import norm
from typing import Dict, Any


def runs_test(data: bytes) -> Dict[str, Any]:
    """
    Run runs test on binary data.

    Args:
        data: Raw byte data to analyze

    Returns:
        Dictionary containing:
        - p_value: Statistical p-value
        - runs_count: Observed number of runs
        - expected_runs: Expected number of runs
        - pass: Whether test passed
    """
    # Convert bytes to binary array
    bits = np.unpackbits(np.frombuffer(data, dtype=np.uint8))
    n = len(bits)

    if n == 0:
        return {"p_value": 0.0, "pass": False, "error": "No data"}

    # Pre-requisite: frequency test should pass
    # (proportion of ones should be close to 0.5)
    ones = np.sum(bits)
    pi = ones / n

    # If proportion is too far from 0.5, runs test is not applicable
    tau = 2 / np.sqrt(n)  # Threshold
    if abs(pi - 0.5) >= tau:
        return {
            "p_value": 0.0,
            "pass": False,
            "error": "Frequency test prerequisite failed",
            "ones_proportion": float(pi),
            "threshold": float(tau),
        }

    # Count runs
    # A run changes when bits[i] != bits[i+1]
    changes = np.diff(bits.astype(int))
    runs = np.sum(np.abs(changes)) + 1  # +1 for the initial run

    # Expected number of runs for random data
    expected_runs = 2 * n * pi * (1 - pi)

    # Test statistic
    numerator = abs(runs - expected_runs)
    denominator = 2 * np.sqrt(2 * n) * pi * (1 - pi)

    if denominator == 0:
        return {
            "p_value": 0.0,
            "pass": False,
            "error": "Division by zero in statistic calculation",
        }

    statistic = numerator / denominator

    # Compute p-value
    p_value = 2 * (1 - norm.cdf(abs(statistic)))

    # Test passes if p_value >= 0.01
    passed = p_value >= 0.01

    return {
        "p_value": float(p_value),
        "statistic": float(statistic),
        "pass": passed,
        "runs_count": int(runs),
        "expected_runs": float(expected_runs),
        "total_bits": int(n),
        "ones_proportion": float(pi),
    }

"""
Frequency (Monobit) Test

Tests whether the proportion of ones and zeros in a binary sequence
is approximately equal (as expected for truly random data).

Reference: NIST SP 800-22 Section 2.1
"""

import numpy as np
from scipy.stats import norm
from typing import Dict, Any


def frequency_test(data: bytes) -> Dict[str, Any]:
    """
    Run frequency test on binary data.

    Args:
        data: Raw byte data to analyze

    Returns:
        Dictionary containing:
        - p_value: Statistical p-value
        - statistic: Test statistic
        - pass: Whether test passed (p_value >= 0.01)
        - ones_count: Number of 1 bits
        - zeros_count: Number of 0 bits
        - total_bits: Total number of bits
    """
    # Convert bytes to binary array
    bits = np.unpackbits(np.frombuffer(data, dtype=np.uint8))
    n = len(bits)

    if n == 0:
        return {
            "p_value": 0.0,
            "statistic": 0.0,
            "pass": False,
            "error": "No data provided",
        }

    # Count ones and zeros
    ones = np.sum(bits)
    zeros = n - ones

    # Calculate test statistic: S = sum of +1 and -1 (1 -> +1, 0 -> -1)
    # S = ones - zeros
    s = ones - zeros

    # Normalized statistic
    s_obs = abs(s) / np.sqrt(n)

    # Compute p-value using complementary error function
    p_value = 2 * (1 - norm.cdf(s_obs))

    # Test passes if p_value >= 0.01 (significance level)
    passed = p_value >= 0.01

    return {
        "p_value": float(p_value),
        "statistic": float(s_obs),
        "pass": passed,
        "ones_count": int(ones),
        "zeros_count": int(zeros),
        "total_bits": int(n),
        "expected_ratio": 0.5,
        "actual_ratio": float(ones / n),
    }

"""
Shannon Entropy Estimation

Measures the entropy (randomness) of data using Shannon's entropy formula.
Higher entropy indicates more randomness.

For random binary data, max entropy = 1.0 bits per bit.
For random bytes, max entropy = 8.0 bits per byte.
"""

import numpy as np
from typing import Dict, Any
from collections import Counter


def shannon_entropy_bits(data: bytes) -> Dict[str, Any]:
    """
    Calculate Shannon entropy of data at bit level.

    Args:
        data: Raw byte data

    Returns:
        Dictionary with entropy metrics
    """
    bits = np.unpackbits(np.frombuffer(data, dtype=np.uint8))
    n = len(bits)

    if n == 0:
        return {"entropy": 0.0, "max_entropy": 0.0, "error": "No data"}

    # Count frequencies
    ones = np.sum(bits)
    zeros = n - ones

    # Calculate probabilities
    p0 = zeros / n if zeros > 0 else 0
    p1 = ones / n if ones > 0 else 0

    # Shannon entropy: H = -sum(p * log2(p))
    entropy = 0.0
    if p0 > 0:
        entropy -= p0 * np.log2(p0)
    if p1 > 0:
        entropy -= p1 * np.log2(p1)

    max_entropy = 1.0  # Maximum entropy for binary

    return {
        "entropy": float(entropy),
        "max_entropy": max_entropy,
        "entropy_ratio": float(entropy / max_entropy),
        "total_bits": int(n),
    }


def shannon_entropy_bytes(data: bytes) -> Dict[str, Any]:
    """
    Calculate Shannon entropy of data at byte level.

    Args:
        data: Raw byte data

    Returns:
        Dictionary with entropy metrics
    """
    n = len(data)

    if n == 0:
        return {"entropy": 0.0, "max_entropy": 0.0, "error": "No data"}

    # Count byte frequencies
    counts = Counter(data)

    # Calculate probabilities and entropy
    entropy = 0.0
    for count in counts.values():
        p = count / n
        entropy -= p * np.log2(p)

    max_entropy = 8.0  # Maximum entropy for bytes (2^8 = 256 possible values)

    return {
        "entropy": float(entropy),
        "max_entropy": max_entropy,
        "entropy_ratio": float(entropy / max_entropy),
        "unique_bytes": len(counts),
        "total_bytes": int(n),
    }


def entropy_test(data: bytes) -> Dict[str, Any]:
    """
    Run comprehensive entropy analysis.

    Args:
        data: Raw byte data

    Returns:
        Combined results from bit and byte level analysis
    """
    bit_entropy = shannon_entropy_bits(data)
    byte_entropy = shannon_entropy_bytes(data)

    # Consider test passed if entropy ratio > 0.95 for both
    passed = (
        bit_entropy.get("entropy_ratio", 0) > 0.95 and
        byte_entropy.get("entropy_ratio", 0) > 0.95
    )

    return {
        "pass": passed,
        "bit_level": bit_entropy,
        "byte_level": byte_entropy,
    }

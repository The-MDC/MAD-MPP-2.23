"""Canonical GARCH(1,1) and the soft sigma bound, dependency-free so it can be parity-tested (engine spec S15, S23, S24).

Mirrors verify/lib/gambit-game-math.ts: garchSigma, softClamp, garchAmplification. Pinned against the TypeScript
golden values by tests/test_garch_parity.py.
"""
import math

# Canonical GARCH(1,1) parameters, identical to verify/lib/gambit-game-math.ts PLATFORM (engine spec S15, S24).
GARCH_OMEGA = 0.00085  # S15 recalibration (was 0.0001): long-run variance 0.017, sigma reverts to ~0.130
GARCH_ALPHA = 0.05
GARCH_BETA = 0.90
GARCH_AMP_COEFF = 0.8
SIGMA_MIN = 0.09  # a stated design choice (flat in calm regimes), not a property
SIGMA_MAX = 0.68
SIGMA_SOFT_WIDTH = 0.02

if not (GARCH_ALPHA + GARCH_BETA < 1):  # S15: fail closed on a non-stationary calibration
    raise ValueError("GARCH calibration is not stationary: alpha + beta must be < 1")


def softplus(z: float) -> float:
    """ln(1 + e^z) without overflow; the same branches as the TypeScript softplus."""
    if z > 30:
        return z
    if z < -30:
        return math.exp(z)
    return math.log1p(math.exp(z))


def soft_clamp(x: float, lo: float = SIGMA_MIN, hi: float = SIGMA_MAX, width: float = SIGMA_SOFT_WIDTH) -> float:
    """Smooth, strictly increasing stand-in for min(hi, max(lo, x)). Port of TypeScript softClamp (S24 parity)."""
    if math.isnan(x):
        return (lo + hi) / 2
    if math.isinf(x):
        return hi if x > 0 else lo
    u = lo + width * softplus((x - lo) / width)
    return hi - width * softplus((hi - u) / width)


def garch_sigma(prev_sigma: float, prev_shock: float) -> float:
    """sigma_{t+1} = SOFTCLAMP(sqrt(omega + alpha*eps^2 + beta*sigma^2), 0.09, 0.68). Port of TypeScript garchSigma."""
    variance = GARCH_OMEGA + GARCH_ALPHA * prev_shock ** 2 + GARCH_BETA * max(prev_sigma, 0.0) ** 2
    return soft_clamp(math.sqrt(variance))


def garch_amplification(sigma: float) -> float:
    """1 + 0.8*SOFTCLAMP(sigma). Was a hard clamp here; now matches TypeScript garchAmplification (S23, S24)."""
    return 1 + GARCH_AMP_COEFF * soft_clamp(sigma)

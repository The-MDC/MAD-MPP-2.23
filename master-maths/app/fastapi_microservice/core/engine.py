import random
import math
from google import genai
from pydantic import BaseModel
import feedparser

from core.garch import GARCH_ALPHA, GARCH_BETA, GARCH_OMEGA, garch_sigma  # S24 parity: one GARCH, shared with the parity tests


class GARCHVolatility:
    def __init__(self):
        self.omega = GARCH_OMEGA
        self.alpha = GARCH_ALPHA
        self.beta = GARCH_BETA
        self.volatility = 0.15

    def update(self, shock: float):
        """One canonical GARCH tick on the soft bound (no hard 0.08/0.65 clamp: that was off-canon, S24)."""
        self.volatility = garch_sigma(self.volatility, shock)
        return self.volatility

class KalmanFilterVolatility:
    def __init__(self):
        self.estimate = 0.15
        self.error_covariance = 1.0
        self.process_noise = 0.01
        self.measurement_noise = 0.1
        
    def update(self, shock: float):
        p_predict = self.error_covariance + self.process_noise
        kalman_gain = p_predict / (p_predict + self.measurement_noise)
        self.estimate = self.estimate + kalman_gain * (shock - self.estimate)
        self.error_covariance = (1 - kalman_gain) * p_predict
        self.estimate = min(0.65, max(0.08, self.estimate))
        return self.estimate

class MADHATEvent(BaseModel):
    text: str
    speaker: str
    category: str
    context: str
    virality_score: float = 0.75

class MADHATFullEngine:
    def __init__(self, gemini_key: str):
        self.garch = GARCHVolatility()
        
        # We can dynamically initialize genai client as a mock if none provided
        try:
            self.gemini = genai.Client(api_key=gemini_key)
        except Exception:
            self.gemini = None

    def scrape_rss(self, urls: list):
        events = []
        for url in urls:
            try:
                feed = feedparser.parse(url)
                for entry in feed.entries[:6]:
                    events.append(MADHATEvent(
                        text = entry.title + " " + entry.get("description", "")[:200],
                        speaker = "Viral Entity",
                        category = "celebrities",
                        context = entry.get("description", ""),
                        virality_score = random.uniform(0.65, 0.96)
                    ))
            except Exception:
                continue
        return events

    async def analyze(self, event: MADHATEvent, roast_severity: int = 70, meme_humour: int = 65):
        # GARCH Stress Test
        shock = min(1.0, event.virality_score * 1.4)
        current_vol = self.garch.update(shock)

        lie_score = min(100.0, event.virality_score * 82 + random.uniform(5, 22))

        # The section 12b brand-impact projection (a stock move and a dollar ad-revenue loss on a nameable subject,
        # generated from a truth score times a volatility) is removed: engine spec S26.

        # Roast with Throttles
        roast_prompt = self._build_roast_prompt(event, lie_score, roast_severity, meme_humour)
        try:
            if self.gemini:
                full_roast = self.gemini.models.generate_content(
                    model="gemini-2.5-flash", contents=roast_prompt
                ).text
            else:
                raise Exception("No client")
        except Exception:
            intensity = "nuclear" if roast_severity > 75 else "savage"
            full_roast = f"High-severity {intensity} roast fallback activated. This completely imploded their credibility."

        markets = self._create_conviction_markets(event, current_vol)

        return {
            "speaker": event.speaker,
            "lie_score": round(lie_score, 1),
            "garch_volatility": round(current_vol * 100, 2),
            "full_roast": full_roast,
            "markets": markets,
            "madconv_score": self._calculate_madconv(lie_score, current_vol)
        }

    def _build_roast_prompt(self, event, lie_score, severity: int, humour: int):
        intensity = "nuclear" if severity > 75 else "savage"
        humour_style = "maximum chaos" if humour > 70 else "balanced dark humour"
        return f"""Write a {intensity} satirical roast in South Park + Dave Chappelle + Onion style.
        Target: {event.speaker} - "{event.text[:160]}..."
        Lie Meter: {lie_score:.1f}/100. Use {humour_style}. Tie heavily to economic damage."""

    def _create_conviction_markets(self, event, vol):
        # S20: publish only what is composed. The four-term form is canon; the other terms (pi, liar_bonus, garch_amp,
        # ...) are a specification and are composed nowhere. S26: the projected-move and ad-revenue markets built on the
        # removed section 12b projection are gone.
        return [
            {"type": "Conviction_Saga", "title": f"Multi-Leg MADConv Saga: {event.speaker}",
             "madconv": "f(t, c, d, ψ) × M_nft × L_θ"}
        ]

    def _calculate_madconv(self, lie_score, vol):
        return round(lie_score * (1 + vol) * 0.85, 1)

# Card-art generator

Generates satirical trading-card portraits for MAD Gambit with FLUX.1-dev and the
Canopus Pixar 3D LoRA, one PNG plus a sidecar JSON per image. It is a **tool**, not
part of the web app: nothing in `verify/` imports it, and it never mints.

## The rule: archetypes only

Prompts describe a **role** ("a founder in a hoodie", "a politician at a podium"),
never a named or recognisable person. `is_archetype_only()` enforces this in code and
refuses, among others:

- two capitalised words in a row ("Wall Street" too: a false refusal costs one rewrite,
  a false pass costs a likeness);
- "looks like", "resembles", "in the likeness of", "based on the real ...".

Do not port the prototype's "Scandal Scraper detects event, celebrity identified" step.

## Run (needs a GPU)

```
cd tools/card-art
python -m venv .venv && .venv/Scripts/activate      # or: source .venv/bin/activate
pip install -r requirements.txt
python generate_card.py --faction disruptors --rarity Rare \
    --prompt "a founder in a hoodie with a unicorn horn growing from their head"
```

- **Download size:** FLUX.1-dev weights are tens of gigabytes, and the model is gated
  on Hugging Face (accept its licence and log in with a token first). Ask before
  downloading on a shared machine. ‹verify› the size and whether the FLUX.1-dev and LoRA
  licences allow commercial NFT use before any art ships.
- **Output:** `tools/card-art/output/` (git-ignored), wherever you run it from. Each
  image has a `.json` sidecar: faction, rarity, prompt, model, seed, time and
  `depicts_real_person: false`.
- **Factions** are the app's eight canonical on-chain ids
  (`FACTION_CANONICAL_IDS` in `verify/lib/gambit-game-math.ts`); **rarity frames**
  follow `RARITY_ORDER` (Common to Mythic). The tests fail if either drifts.

## Tests (no GPU, no download)

```
python -m unittest discover -s tools/card-art -p "test_*.py" -v
```

CI runs them in `.github/workflows/card-art.yml` and fails if no tests ran.

## Not done yet

- **CA3:** a script that moves approved PNGs into the next free
  `verify/public/cards/NNN.png` (never 001 to 025), updates `manifest.json` and reruns
  `node verify/scripts/gen-card-art.mjs` so `CARD_ART_COUNT` stays true.
- **CA5:** an in-app trigger, only if the founder chooses it (it spends money on a
  hosted FLUX endpoint; Vercel cannot run FLUX).

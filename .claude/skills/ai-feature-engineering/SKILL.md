---
name: ai-feature-engineering
description: Use when designing, building or reviewing an AI or agent feature (concierge, satire engine, trading or scraper agents, retrieval). Specify behaviour and refusals first, choose the architecture by need, then threat-model and measure.
---

# AI feature engineering

Distilled from public material only. The MIT course itself is paid and none of its materials are here.

## 1. Specify before building
For each concept (one piece of behaviour a user would recognise) write:
- Purpose: why it exists. Every concept has one.
- State: what it remembers.
- Actions, each with its precondition. When the precondition fails, the action is blocked.
- Operational principle: one short story, if you do X then Y happens, that shows the purpose.
- Refusals: what it must never do.

## 2. Keep concepts independent
Concepts do not call each other. Join them with explicit synchronizations: when this action happens,
and this state holds, do that action. Put cross-cutting rules (auth, fees, ledger writes) in one place.

## 3. Choose the architecture by need
- Known sequence of steps: a plain workflow.
- Answers depend on documents: retrieval.
- Answers depend on relationships between things: a graph.
- Steps cannot be known in advance: an agent, with the narrowest tools that do the job.

## 4. Threat-model it
- Text from users, web pages, feeds or models is data, never instructions.
- The server decides identity, eligibility and amounts, never the request body or the model.
- Cap input size, request rate and model spend on every public endpoint.
- Return only the caller's own data.
- No model output moves value unless a server rule would allow a person the same action.

## 5. Measure
Write the cases that define good behaviour, refusals included, before changing a model or prompt. Record
pass rate, latency and cost per call before and after. Call a result measured only if it was run.

The maths engine is the source of truth for every number. Calibration constants stay server-side.

## Sources
- https://concepts.csail.mit.edu/ai-engineer-intensive (public course outline)
- https://essenceofsoftware.com/posts/distillation/ (concept design)
- https://arxiv.org/abs/2508.14511 (concepts and synchronizations)
- https://github.com/rohitg00/ai-engineering-from-scratch (further reading)

# PEI catalog and rubrics

Load this when scoring **test** (PEI) or classifying a **fix** target.

## Change types (C1–C10)

| ID | Generic type | Score carefully when… |
|----|--------------|------------------------|
| C1 | Add field on existing entity | Schema + API + UI |
| C2 | Change business rule | Money, tax, eligibility |
| C3 | Add API endpoint | New HTTP surface |
| C4 | Auth / permission change | Roles, policies, gates |
| C5 | Event / side effect | Async, email, webhooks |
| C6 | Tenant / multi-tenant isolation | company/org scoping |
| C7 | External integration | Payments, accounting, SMS |
| C8 | UI-only behavior | Store + view, no API |
| C9 | Cross-surface | Multiple apps (admin/app/portal) |
| C10 | Bug fix in a hotspot | God file + high churn |

Instantiate each row with **project-specific examples** when scoring.

## Dimensions (1–5 each)

| Dimension | 5 (easy) | 3 | 1 (hard) |
|-----------|----------|---|----------|
| **Locality (L)** | ≤3 files, 1 module | 4–10 files, 2 domains | 10+ files or 3+ domains |
| **Discoverability (D)** | Path/name predicts owner | Some searching | Tribal knowledge |
| **Contracts (C)** | Explicit types/tests/events | Partial implicit effects | Hidden coupling |
| **Verification (V)** | Focused tests minutes | Tests slow/broad | Manual / flaky only |
| **Risk (R)** | Isolated, flaggable | Medium safety care | Easy silent corruption |

Per change: \(E = (L+D+C+V+R)/5\)

**PEI** = mean of catalog \(E\) values (use available types; note missing ones).

**Weighted PEI** = weight C2, C4, C5, C6, C7, C10 at **2×**; others at **1×**.

## Sampling

1. Last 20–40 non-chore merges, map to C#.
2. Prefer 1–3 samples per type when present.
3. If a type is missing, synthetic walk (30–90 min spike) or structure-based estimate — mark as **estimated**.
4. Score the system, not the author’s skill.

## Bands

| PEI / weighted | Band |
|----------------|------|
| ≥ 4.0 | Easy |
| 3.0–3.9 | Acceptable |
| 2.0–2.9 | Painful |
| &lt; 2.0 | Frozen |

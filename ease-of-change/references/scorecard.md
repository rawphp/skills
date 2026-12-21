# Floors, ceilings, and peel budgets

## PEI floors (stay **at or above**)

| Metric | Floor | Target |
|--------|------:|-------:|
| Weighted PEI | **3.5** | **4.0** |
| Unweighted PEI | **3.5** | **4.0** |
| Each of C2, C4, C6, C7 | **3.0** | **3.5+** |
| C10 hotspot bugfix | **2.5** | **3.0+** |

Red line: any critical type &lt; 3.0, or weighted PEI &lt; 3.0 → stop feature thrash; invest in seams.

There is **no useful max PEI**. Do not chase 5.0 on multi-tenant money products.

## Cost ceilings (stay **below**)

| Signal | Soft max | Hard max |
|--------|----------|----------|
| Files touched (typical domain change) | 8 | 12 |
| Domains / apps touched | 2 | 3 |
| Focused verify time | 3 min | 10 min |
| Full suite (if used as ship gate) | 20 min | 45 min |
| Service / module LOC | 800 | 1200 |
| UI SFC / large component LOC | 800 | 1500 |
| Controller / handler LOC | 400 | 600 |

## Hotspot risk bands (measure script)

| Band | Rule |
|------|------|
| critical | score ≥15k OR LOC ≥2k OR (churn ≥10 and LOC ≥800) |
| high | score ≥8k OR LOC ≥1200 OR (churn ≥8 and LOC ≥500) |
| medium | score ≥3k OR LOC ≥800 OR churn ≥6 |
| low | else |

`score = commits_in_window × current_LOC`

## fix target selection order

1. Production path with **critical** band and highest score  
2. Else **high** band over LOC budget  
3. Else largest god file with churn ≥ 3  
4. Skip vendor, generated, and pure test files unless extracting production under test  

**Ship rule:** every `fix` creates branch `ease/peel-<slug>`, commits after focused
tests, pushes, and opens a PR. Incomplete without a PR URL. Do not merge unless asked.

## Chat scorecard template

```text
PROJECT EASE OF CHANGE — SCORECARD
Date: ____   Project: ____

1. PEI ........................ __ / 5.0
   Weighted PEI ............... __ / 5.0
   vs floor 3.5 ............... ABOVE | BELOW

2. Dimension averages
   Locality ........ __
   Discoverability . __
   Contracts ....... __
   Verification .... __
   Risk/Safety ..... __

3. Feedback loop (measured)
   Focused verify ...... ____
   Full gate ........... ____ / n/a

4. Structure
   Top 5 hotspots ...... (path score)
   God files over budget ____

5. Verdict: Easy | Acceptable | Painful | Frozen
   Top 3 investments:
   1.
   2.
   3.
```

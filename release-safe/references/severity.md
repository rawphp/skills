# Severity and open vs addressed

Read in step 6 of `SKILL.md`, before assigning severity or splitting Issues
from the breaking inventory.

| Severity | Meaning |
|----------|---------|
| **blocker** | Library: client break without adequate documentation/versioning/mitigation; data loss; secrets; wrong migration strategy. Project: ship would corrupt data, leak secrets, or leave no deploy path. |
| **major** | Client-visible break or default flip that would surprise consumers **if undocumented**; ops behavior change; stub→real without integrator notes. |
| **minor** | Residual open docs debt, low-risk tweak still missing an override note, tiny edge risk still unaddressed. |

**Library approval rule:** any **blocker** → **Not approved**.  
**Project approval rule:** only **blocker** ship-stoppers (not "we renamed an internal service").  
**Monorepo:** any library package with a blocker → overall **Not approved**.

### Issues vs inventory (mandatory)

| Bucket | What goes here |
|--------|----------------|
| **Issues** | **Open** risks only — still need action before ship (missing CHANGELOG, incomplete mitigation, secrets, data-loss path, silent break). |
| **Breaking inventory** | Full factual list of client-visible breaks in the change set (including already-mitigated ones). |
| **Addressed (optional short)** | Breaks that were open candidates but are **already adequately mitigated** in this change set (named in CHANGELOG/upgrade notes with consumer impact, dual-write, deprecation, etc.). |

**Addressed rule:** If mitigation is present and adequate (CHANGELOG / upgrade notes name the break + consumer impact for 0.x libraries; or equivalent migration/deprecation), that item is **recorded in inventory**, **not** listed under Issues, and must **not** be re-raised on later gate runs of the same change set unless:

- the production diff or public surface **changes**, or  
- mitigation was **removed/weakened**, or  
- a **new** break appears.

Do **not** pad Issues with “major but documented” items solely to look thorough. Approved + empty Issues is correct when every break is inventoried and already addressed.

**Unlisted majors:** library / 0.x client-visible breaks **not** named in CHANGELOG/upgrade notes → treat as **open** (blocker if silent ship risk is high; else major open issue) → default **Not approved** until named. Optional path: draft release-note text and wait for user confirm to treat as addressed.

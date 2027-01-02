# Architecture dimensions (baseline map)

Read this during **Baseline** before drafting happiness criteria.
Do **not** skip straight to large-file peels. Size is one optional signal under *internal structure* — never the primary architecture model.

Fill every dimension that applies to the scoped system. Mark N/A only when truly irrelevant (e.g. no external integrations).

---

## 1. Product / application design

What the system is for and what it refuses to become.

| Capture | Questions |
|---------|-----------|
| Product job | One sentence: what value does this deliver? |
| Boundary | In-scope vs out-of-scope (product is / is not) |
| Deployable units | Apps, packages, binaries, services — what ships independently? |
| Non-goals | What must not grow into this codebase? |
| Success shape | How would a maintainer know the architecture still serves the product? |

**Smell if missing:** refactors optimize code shape without protecting product boundaries.

---

## 2. Domains / bounded contexts

Cohesive areas of meaning and ownership (not folder names alone).

| Capture | Questions |
|---------|-----------|
| Domain list | 3–12 named domains (e.g. billing, identity, catalog, invoke-governance) |
| Owns / must-not-own | Per domain: data, decisions, side effects it owns; what it must never own |
| Ubiquitous language | Key terms that must stay consistent at boundaries |
| Cross-domain rules | Which domain is law when two touch? |

**Smell if missing:** steps only rename or split files inside one god module.

---

## 3. Functional designs (vertical slices)

User/system capabilities as end-to-end flows — independent of class size.

| Capture | Questions |
|---------|-----------|
| Critical flows | 3–8 named flows (e.g. place order, approve invoice, agent tool invoke) |
| Owner per flow | Which domain/package is the choke point? |
| Dual-path risk | Can the same business mutation happen outside that choke point? |
| Happy / deny / edge | Authz fail, validation fail, idempotent replay, crash recovery, etc. |

**Smell if missing:** “happy” ignores whether the product still has one write path per operation.

---

## 4. Logical modules and contracts

How modules are allowed to talk — public façades vs internals.

| Capture | Questions |
|---------|-----------|
| Modules | Packages, layers, or bounded folders with clear jobs |
| Public surface | Interfaces, façades, exported APIs each module exposes |
| Internals | Types that must not be imported from outside |
| Dependency direction | Allowed arrows; forbidden reverse dependencies |
| Port vs adapter | Domain depends on ports; infrastructure implements them |

**Smell if missing:** siblings import concrete gods; contracts exist but are bypassed.

---

## 5. Integrations and external edges

Peers, protocols, stores, clients, vendors.

| Capture | Questions |
|---------|-----------|
| Integration list | HTTP clients, queues, DBs, LLM SDKs, bots, third-party APIs |
| Trust boundary | What is untrusted input? What is server-derived? |
| Ownership | Which package owns the wire protocol / driver? |
| Failure modes | Timeouts, partial writes, retries, version skew |
| Dual path | Does an integration open a second mutation path? |

**Smell if missing:** peels leave integration law mixed into domain or core.

---

## 6. Runtime topology and surfaces

How the system is entered and run.

| Capture | Questions |
|---------|-----------|
| Entrypoints | HTTP, CLI, jobs, webhooks, MCP, agent tools, Artisan |
| Process model | Request/response, workers, long-running loops |
| Config / feature flags | What enables surfaces; fail-closed vs soft-disable |
| Identity / tenancy | Actor derivation, scope, multi-tenant rules |

**Smell if missing:** surface adapters grow domain logic; ambient identity reappears.

---

## 7. Data ownership and persistence

Who writes what, and where truth lives.

| Capture | Questions |
|---------|-----------|
| Aggregates / stores | Tables, files, caches — owner domain |
| Write authority | Single writer per business fact when required |
| Read models | Derived vs source of truth |
| Migrations / schema | Who owns evolution of store shape |

**Smell if missing:** controllers or channels write the same state as domain services.

---

## 8. Cross-cutting governance

Rules that must apply on every path.

| Capture | Questions |
|---------|-----------|
| Authn / authz | Where enforced; cannot be skipped by a surface |
| Validation | Client UX vs server law |
| Idempotency / retries | Mutating paths |
| Audit / observability | Best-effort vs strict; what must not roll back domain success |
| Approvals / human gates | State machines, exactly-once |

**Smell if missing:** one surface “forgets” a policy the others enforce.

---

## 9. Internal structure (secondary)

Only after 1–8 are mapped. LOC and peels are **tactics**, not goals.

| Capture | Questions |
|---------|-----------|
| Hotspots | Large types that hide multiple domains or stages |
| Cohesion | Does a large file own one job or many? |
| Extract candidates | Only if extract advances a criterion from 1–8 |
| Testability | Interfaces vs hard-wired IO |

**Anti-pattern:** happiness criteria that are only “file X ≤ N lines” with no domain/contract outcome.

---

## 10. Intended vs implemented

For each dimension above, note gaps:

| Intended (docs/spec/AGENTS) | Implemented (code imports/call graph) | Gap severity |
|----------------------------|----------------------------------------|--------------|
| … | … | high / med / low |

High-severity gaps are the best happiness-criteria candidates.

---

## Turning the map into criteria

Bind each criterion to a **lens** and a **verify command** from
`architecture-lenses.md`. A criterion with no command is not met.

Prefer criteria that close an **intended-vs-implemented** gap:

| Strong | Weak |
|--------|------|
| Messaging only mutates via `CapabilityBus`; no domain `run()` outside registry | “ProcessTelegramUpdate is smaller” |
| Domain module has one public façade; zero outside imports of internals | “more modular” |
| All mutating HTTP paths share one controller tree / one pipeline | “cleaner controllers” |
| Integration X lives only in package Y; core has no vendor types | “less coupling” |
| Flow F has a single write authority; dual path goes through it with the same answers | “SOLID” |

Peel/extract is allowed **as a step** when it implements a strong criterion — never as the definition of happy.

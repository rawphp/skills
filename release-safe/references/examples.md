# Worked examples

Read when unsure how a verdict should look for a library, project, 0.x or
monorepo-mixed change set.

### Example: library Not approved

```text
Target: feature/drop-bar vs main
Kind: library
Packages reviewed: mesoprep-core

## Verdict
Not approved
Library: public method MealPlan::computeMacros() removed with no CHANGELOG entry.

## Issues
1. [blocker] [mesoprep-core] Removed MealPlan::computeMacros()
   What: Public method deleted from published Composer package.
   Client impact: Host apps calling computeMacros() fail at compile/runtime.
   Mitigation present: no — CHANGELOG only says "internal cleanup".

## Breaking inventory (libraries / mixed)
- Removed public method MealPlan::computeMacros()

## Release notes draft (if Not approved or majors exist)
- BREAKING: Removed MealPlan::computeMacros(); migrate to MacroCalculator::forPlan().
```

### Example: project Approved (internal renames only)

```text
Target: feature/admin-routes vs main
Kind: project
Packages reviewed: n/a

## Verdict
Approved
Project: internal route/service renames only; no secrets, no destructive migration, deploy path intact.

## Issues
(none)

## Breaking inventory (libraries / mixed)
- none

## Safe / additive (optional, short)
- Admin route renames with app-owned clients
```

### Example: library Approved (0.x breaks already documented)

```text
Target: fix/cli-ux vs main
Kind: monorepo-mixed
Packages reviewed: packages/capabilities-cli

## Verdict
Approved
CLI 0.x contract changes are named in CHANGELOG Unreleased with consumer impact; no open ship risks.

## Issues
(none)

## Breaking inventory (libraries / mixed)
- Bare CLI exit 0 (was 2)
- MCP error.data wire keys (snake_case, not Go field names)
- --human stderr short summary only

## Addressed
- Exit / MCP / --human breaks → CHANGELOG [Unreleased] “Changed (0.x agent/script contract)” + agents.md

## Safe / additive (optional, short)
- auth status --json; catalog --include-schemas
```

### Example: monorepo-mixed Not approved

```text
Target: feature/webhook-v2 vs main
Kind: monorepo-mixed
Packages reviewed: packages/sdk (library), apps/web (project)

## Verdict
Not approved
Monorepo: packages/sdk removed webhook field client_id without deprecation or CHANGELOG.

## Issues
1. [blocker] [packages/sdk] Removed webhook payload field client_id
   What: Required JSON field removed from published webhook contract.
   Client impact: Integrators parsing client_id break.
   Mitigation present: no
```

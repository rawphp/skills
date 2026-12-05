# Breaking surfaces and other release checks

Read in step 4 of `SKILL.md`, for every changed package, before building the
breaking inventory.

## Public surface discovery

Before inventorying breaks, **prove the public surface** for each changed package:

1. Package manifest: `composer.json` / `package.json` exports / `go.mod` module path / published name.
2. Explicit public markers: `export`, `pub`, public classes in PSR roots, OpenAPI/proto, CLI entrypoints.
3. Facades, contracts, HTTP routes, MCP/tool schemas, event payload types.
4. If unsure whether a symbol is public, treat it as **public** for libraries (fail closed).

## What not to flag (project)

Project non-blockers — do **not** flag as blocker for projects:

- Internal service renames, private helpers, app-owned route renames
- DB renames the app owns end-to-end with coordinated deploy
- Pure refactors with no external client

Still **always** flag for projects: secrets, destructive migrations without plan, broken deploy/rollback, external webhooks you don't own (treat those like library wire).

## 4.1 Public code API (libraries — highest weight)

Flag when **external callers** of the package can break:

- Removed/renamed public class, function, method, export, constant, enum case  
- Return type or parameter type change (including `T` → wrapper type)  
- Constructor arity / required dependency change  
- Interface / trait / protocol new required methods  
- Visibility change (public → internal/protected)  
- Exception types thrown for the same call path (throw → result type, or new throws)  
- Semantic change with same signature (success path now fails, ignores vs checks results, different status machine)

**Not issues (usually):** private/internal symbols; pure additive methods with defaults; new optional config with safe defaults.

## 4.2 Wire contracts (libraries + any project with external clients)

- Response JSON shape fields renamed/removed; new **required** request fields  
- Status code meaning changes for the same URL/action  
- Stub → real that changes body or error behavior clients already coded against  
- Error `code` / envelope fields; idempotency headers; auth schemes  
- CLI flags, exit codes, stdout machine formats  
- Event / webhook / job payload fields  
- MCP/tool schemas, agent tool names, catalog fields  

## 4.3 Config, env, defaults

- Renamed/removed env keys or config paths without alias  
- Default value change that alters runtime (model IDs, TTLs, feature flags default on/off)  
- Surface enabled/disabled default flips  

## 4.4 Data & migrations

- Editing an **already-shipped** migration instead of a new one  
- Non-null columns without backfill; destructive drops; type narrowing  
- New statuses/enums written to DB without dual-read  
- Indexes/uniqueness that can fail on existing data  

## 4.5 Runtime / ops semantics

- No-op job → real side effects  
- Fail-open → fail-closed (or reverse) on auth, tools, peers  
- Queue timeout/tries changes; claim TTL coupling  
- Peer package version constraints tightened  

## 4.6 Behavioral "same API, different law"

Highest client surprise when signature is stable but:

- Results of side effects are now checked (was fire-and-forget success)  
- Reject/accept/cancel allowed from more or fewer states  
- Validation stricter (empty object, required fields, formats)  
- Ordering, idempotency keys, or double-invoke protection changes outcomes  

These count as **breaking** for libraries even without type errors.

## Other release-safe checks (always)

Beyond API breaks, still scan for ship risk:

| Area | Fail / flag when |
|------|------------------|
| **Secrets** | Secrets, tokens, private keys committed; `.env` not example-only |
| **Changelog honesty** | Library release without CHANGELOG (or Unreleased) naming the breaks |
| **Version story** | Tag/version claims stable while breaks undocumented; package version file vs tag mismatch |
| **Install path** | Docs claim Packagist/stable while residual; consumers lack upgrade path |
| **Tests as contract** | Critical public paths lack unit coverage of new fail/edge wire outcomes (library) |
| **Peer matrix** | Enabled surface without required peer; adapter version drift |
| **Feature flags** | Half-shipped surface registered when disabled should register nothing |
| **Rollback** | One-way destructive migration with no note for project deploys |
| **Multi-package monorepo** | Core break without coordinated sibling package notes |
| **Binary/CLI** | Unsigned/missing release artifacts only if this release claims binary distribution |

Project-only (do **not** block solely for API breaks):

- Internal refactors, route renames with app-owned clients, DB renames the app owns  
- Still **block** on secrets, data-loss migrations without plan, deploy/test red if those are part of "release"

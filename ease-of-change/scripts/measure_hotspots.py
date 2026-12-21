#!/usr/bin/env python3
"""Measure codebase hotspots: churn × LOC over a git window. Writes JSON + HTML."""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from collections import Counter
from datetime import datetime, timezone
from html import escape
from pathlib import Path
from typing import Any


def run(cmd: list[str], cwd: Path) -> str:
    r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(
            f"command failed ({r.returncode}): {' '.join(cmd)}\n{r.stderr.strip()}"
        )
    return r.stdout


def loc(path: Path) -> int:
    try:
        with path.open("r", errors="ignore") as f:
            return sum(1 for _ in f)
    except OSError:
        return 0


def domain_of(path: str) -> str:
    if path.startswith("app/Services") or "/Services/" in path:
        return "Services"
    if path.startswith("app/Models") or "/Models/" in path:
        return "Models"
    if "Http/Controllers" in path or path.startswith("app/Http/Controllers"):
        return "Controllers"
    if path.startswith("app/Http") or "/Http/" in path:
        return "HTTP"
    if "/Events/" in path or path.startswith("app/Events"):
        return "Events"
    if "/Listeners/" in path or path.startswith("app/Listeners"):
        return "Events"
    if "/components/" in path and path.endswith((".vue", ".tsx", ".jsx")):
        return "UI components"
    if "/views/" in path and path.endswith((".vue", ".tsx", ".jsx")):
        return "UI views"
    if "/stores/" in path:
        return "Stores"
    if path.startswith("resources/") or path.startswith("src/") or path.startswith("frontend/"):
        return "Frontend other"
    if path.startswith("routes/") or path.endswith("routes.ts") or path.endswith("routes.js"):
        return "Routes"
    if path.startswith("tests/") or path.startswith("test/") or "/__tests__/" in path:
        return "Tests"
    if path.startswith("app/") or path.startswith("lib/") or path.startswith("pkg/"):
        return "App other"
    return "Other"


def risk_band(score: int, lines: int, churn: int) -> str:
    if score >= 15000 or lines >= 2000 or (churn >= 10 and lines >= 800):
        return "critical"
    if score >= 8000 or lines >= 1200 or (churn >= 8 and lines >= 500):
        return "high"
    if score >= 3000 or lines >= 800 or churn >= 6:
        return "medium"
    return "low"


def git_churn(repo: Path, days: int, roots: list[str]) -> Counter[str]:
    since = f"{days} days ago"
    args = ["git", "log", f"--since={since}", "--name-only", "--pretty=format:", "--"] + roots
    out = run(args, repo)
    return Counter(p for p in out.splitlines() if p.strip())


SKIP_PATH_PARTS = {
    "node_modules",
    "vendor",
    ".git",
    "dist",
    "build",
    "coverage",
    "storage",
}
SKIP_BASENAMES = {
    "package-lock.json",
    "composer.lock",
    "yarn.lock",
    "pnpm-lock.yaml",
    "product-updates.json",
    "CHANGELOG.md",
}


def should_skip(rel: str) -> bool:
    parts = Path(rel).parts
    if any(p in SKIP_PATH_PARTS for p in parts):
        return True
    name = Path(rel).name
    if name in SKIP_BASENAMES:
        return True
    # Generated or bulk data dumps
    if rel.startswith("resources/data/") and name.endswith(".json"):
        return True
    return False


def collect_rows(repo: Path, churn: Counter[str]) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for rel, c in churn.items():
        if should_skip(rel):
            continue
        path = repo / rel
        if not path.is_file():
            continue
        lines = loc(path)
        if lines < 50 and c < 3:
            continue
        rows.append(
            {
                "path": rel,
                "churn": c,
                "loc": lines,
                "score": c * lines,
                "domain": domain_of(rel),
                "ext": path.suffix or "(none)",
                "band": risk_band(c * lines, lines, c),
            }
        )
    rows.sort(key=lambda r: -r["score"])
    return rows


def collect_god(repo: Path, churn: Counter[str]) -> list[dict[str, Any]]:
    specs: list[tuple[str, str, int, tuple[str, ...]]] = [
        ("service", "Services", 800, ("*.php", "*.ts", "*.js", "*.py", "*.go", "*.rb")),
        ("controller", "Controllers", 600, ("*.php", "*.ts", "*.js")),
        ("model", "Models", 500, ("*.php", "*.ts", "*.py", "*.rb")),
        ("vue", "UI", 1200, ("*.vue",)),
    ]
    god: list[dict[str, Any]] = []
    seen: set[str] = set()

    # Generic walks
    walk_roots = [
        ("app/Services", "service", 800, {".php", ".ts", ".js", ".py", ".go"}),
        ("app/Http/Controllers", "controller", 600, {".php", ".ts", ".js"}),
        ("app/Models", "model", 500, {".php", ".ts", ".py"}),
        ("resources/js", "vue", 1200, {".vue"}),
        ("src", "service", 800, {".ts", ".js", ".py", ".go"}),
        ("lib", "service", 800, {".ts", ".js", ".py", ".go", ".rb"}),
    ]
    for root, kind, min_loc, exts in walk_roots:
        base = repo / root
        if not base.is_dir():
            continue
        for p in base.rglob("*"):
            if not p.is_file() or p.suffix not in exts:
                continue
            rel = str(p.relative_to(repo))
            if rel in seen:
                continue
            lines = loc(p)
            if lines < min_loc:
                continue
            c = churn.get(rel, 0)
            seen.add(rel)
            god.append(
                {
                    "path": rel,
                    "loc": lines,
                    "churn": c,
                    "score": c * lines,
                    "kind": kind if kind != "vue" or p.suffix == ".vue" else kind,
                    "domain": domain_of(rel),
                    "band": risk_band(c * lines, lines, c),
                }
            )
    # Also catch large Vue/TSX outside resources/js
    for pattern in ("**/*.vue",):
        for p in repo.glob(pattern):
            if not p.is_file() or "node_modules" in p.parts or "vendor" in p.parts:
                continue
            rel = str(p.relative_to(repo))
            if rel in seen:
                continue
            lines = loc(p)
            if lines < 1200:
                continue
            c = churn.get(rel, 0)
            seen.add(rel)
            god.append(
                {
                    "path": rel,
                    "loc": lines,
                    "churn": c,
                    "score": c * lines,
                    "kind": "vue",
                    "domain": domain_of(rel),
                    "band": risk_band(c * lines, lines, c),
                }
            )
    god.sort(key=lambda g: -g["loc"])
    return god


def tenancy_signals(repo: Path) -> dict[str, int]:
    models = repo / "app" / "Models"
    if not models.is_dir():
        return {}
    cs = inline = company_id = 0
    for p in models.rglob("*.php"):
        if "Scopes" in p.parts:
            continue
        text = p.read_text(errors="ignore")
        if "company_id" in text:
            company_id += 1
        if "CompanyScope" in text:
            cs += 1
        if "auth()->user()->company_id" in text:
            inline += 1
    return {
        "company_scope": cs,
        "inline_auth_scope": inline,
        "with_company_id": company_id,
    }


def render_html(data: dict[str, Any]) -> str:
    meta = data["meta"]
    top_score = data["top_score"]
    top_churn = data["top_churn"]
    top_loc = data["top_loc"]
    god = data["god"]
    dom_scores = data["domain_scores"]
    dom_sorted = sorted(dom_scores.items(), key=lambda x: -x[1])
    max_dom = max((s for _, s in dom_sorted), default=1)

    def fmt(n: int) -> str:
        return f"{n:,}"

    def rows_html(items: list[dict[str, Any]], with_kind: bool = False) -> str:
        out = []
        for i, r in enumerate(items, 1):
            band = r.get("band") or risk_band(r["score"], r["loc"], r["churn"])
            if with_kind:
                out.append(
                    f"""<tr data-kind="{escape(r.get('kind', ''))}" data-band="{band}" data-path="{escape(r['path'].lower())}" data-domain="{escape(r.get('domain', ''))}">
  <td class="rank">{i}</td>
  <td class="path"><code>{escape(r['path'])}</code></td>
  <td><span class="pill pill-kind">{escape(r.get('kind', ''))}</span></td>
  <td class="num">{fmt(r['loc'])}</td>
  <td class="num">{fmt(r['churn'])}</td>
  <td class="num score">{fmt(r['score'])}</td>
  <td><span class="band band-{band}">{band}</span></td>
</tr>"""
                )
            else:
                out.append(
                    f"""<tr data-domain="{escape(r['domain'])}" data-band="{band}" data-path="{escape(r['path'].lower())}">
  <td class="rank">{i}</td>
  <td class="path"><code>{escape(r['path'])}</code></td>
  <td class="domain"><span class="pill">{escape(r['domain'])}</span></td>
  <td class="num">{fmt(r['churn'])}</td>
  <td class="num">{fmt(r['loc'])}</td>
  <td class="num score">{fmt(r['score'])}</td>
  <td><span class="band band-{band}">{band}</span></td>
</tr>"""
                )
        return "\n".join(out)

    bars = []
    for name, score in dom_sorted[:12]:
        pct = max(4, int(100 * score / max_dom))
        bars.append(
            f"""<div class="bar-row">
  <div class="bar-label">{escape(name)}</div>
  <div class="bar-track"><div class="bar-fill" style="width:{pct}%"></div></div>
  <div class="bar-val">{fmt(score)}</div>
</div>"""
        )

    crit = sum(1 for r in top_score if (r.get("band") or risk_band(r["score"], r["loc"], r["churn"])) == "critical")
    high = sum(1 for r in top_score if (r.get("band") or risk_band(r["score"], r["loc"], r["churn"])) == "high")
    tenancy = meta.get("tenancy") or {}
    tenancy_block = ""
    if tenancy:
        tenancy_block = f"""
  <section>
    <h2>Tenancy pattern signals (Laravel-style repos)</h2>
    <p class="desc">Informational — inconsistent scoping raises tenant-sensitive change cost.</p>
    <div class="grid" style="margin-bottom:0">
      <div class="stat"><div class="label">CompanyScope models</div><div class="value">{tenancy.get('company_scope', 0)}</div></div>
      <div class="stat high"><div class="label">Inline auth() scope</div><div class="value">{tenancy.get('inline_auth_scope', 0)}</div></div>
      <div class="stat"><div class="label">Models with company_id</div><div class="value">{tenancy.get('with_company_id', 0)}</div></div>
    </div>
  </section>"""

    domain_opts = "".join(f'<option value="{escape(n)}">{escape(n)}</option>' for n, _ in dom_sorted)

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Ease of Change — Hotspots</title>
<style>
  :root {{
    --bg: #0b0f14; --panel: #121820; --panel2: #18212c; --border: #243041;
    --text: #e7eef7; --muted: #8fa3b8; --accent: #5b9dff; --accent2: #3dd6c6;
    --critical: #ff5c7a; --high: #ffb020; --medium: #f0e14a; --low: #3ecf8e;
    --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    --sans: "Segoe UI", system-ui, -apple-system, sans-serif;
  }}
  * {{ box-sizing: border-box; }}
  body {{
    margin: 0; font-family: var(--sans); color: var(--text); line-height: 1.45; min-height: 100vh;
    background: radial-gradient(1200px 600px at 10% -10%, #1a2a44 0%, transparent 55%),
      radial-gradient(900px 500px at 100% 0%, #14352f 0%, transparent 50%), var(--bg);
  }}
  header {{
    padding: 2rem 1.5rem 1.25rem; border-bottom: 1px solid var(--border);
    background: linear-gradient(180deg, rgba(18,24,32,.9), rgba(18,24,32,.4));
    backdrop-filter: blur(8px); position: sticky; top: 0; z-index: 20;
  }}
  header .wrap, main, footer .wrap {{ max-width: 1200px; margin: 0 auto; }}
  h1 {{ margin: 0 0 .35rem; font-size: 1.65rem; letter-spacing: -0.02em; }}
  .sub {{ color: var(--muted); font-size: .95rem; }}
  .meta-row {{ display: flex; flex-wrap: wrap; gap: .5rem .75rem; margin-top: .9rem; }}
  .chip {{
    background: var(--panel2); border: 1px solid var(--border); border-radius: 999px;
    padding: .28rem .7rem; font-size: .8rem; color: var(--muted);
  }}
  .chip strong {{ color: var(--text); font-weight: 600; }}
  main {{ padding: 1.5rem; }}
  .grid {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: .9rem; margin-bottom: 1.25rem; }}
  @media (max-width: 900px) {{ .grid {{ grid-template-columns: repeat(2, 1fr); }} }}
  @media (max-width: 520px) {{ .grid {{ grid-template-columns: 1fr; }} }}
  .stat {{
    background: var(--panel); border: 1px solid var(--border); border-radius: 14px; padding: 1rem 1.1rem;
  }}
  .stat .label {{ color: var(--muted); font-size: .78rem; text-transform: uppercase; letter-spacing: .04em; }}
  .stat .value {{ font-size: 1.55rem; font-weight: 700; margin-top: .25rem; }}
  .stat .hint {{ color: var(--muted); font-size: .8rem; margin-top: .2rem; }}
  .stat.critical .value {{ color: var(--critical); }}
  .stat.high .value {{ color: var(--high); }}
  .stat.ok .value {{ color: var(--accent2); }}
  section {{
    background: var(--panel); border: 1px solid var(--border); border-radius: 16px;
    padding: 1.1rem 1.2rem 1.2rem; margin-bottom: 1.1rem;
  }}
  section h2 {{ margin: 0 0 .35rem; font-size: 1.15rem; }}
  section p.desc {{ margin: 0 0 1rem; color: var(--muted); font-size: .9rem; }}
  .toolbar {{ display: flex; flex-wrap: wrap; gap: .6rem; margin-bottom: .85rem; align-items: center; }}
  input[type="search"], select {{
    background: var(--panel2); border: 1px solid var(--border); color: var(--text);
    border-radius: 10px; padding: .5rem .7rem; font: inherit; min-width: 180px;
  }}
  input[type="search"] {{ flex: 1; min-width: 220px; }}
  table {{ width: 100%; border-collapse: collapse; font-size: .86rem; }}
  th, td {{ text-align: left; padding: .55rem .5rem; border-bottom: 1px solid var(--border); vertical-align: top; }}
  th {{
    color: var(--muted); font-weight: 600; font-size: .75rem; text-transform: uppercase;
    letter-spacing: .04em; position: sticky; top: 0; background: var(--panel);
  }}
  .table-wrap {{ overflow: auto; max-height: 560px; border: 1px solid var(--border); border-radius: 12px; }}
  .path code {{ font-family: var(--mono); font-size: .78rem; color: #cfe0f5; word-break: break-all; }}
  .num {{ font-variant-numeric: tabular-nums; font-family: var(--mono); font-size: .8rem; }}
  .score {{ color: var(--accent); font-weight: 600; }}
  .rank {{ color: var(--muted); width: 2.2rem; }}
  .pill {{
    display: inline-block; background: var(--panel2); border: 1px solid var(--border);
    border-radius: 999px; padding: .12rem .5rem; font-size: .72rem; color: var(--muted); white-space: nowrap;
  }}
  .pill-kind {{ color: var(--accent2); border-color: #245a55; }}
  .band {{
    display: inline-block; border-radius: 999px; padding: .12rem .5rem; font-size: .72rem;
    font-weight: 700; text-transform: uppercase; letter-spacing: .03em;
  }}
  .band-critical {{ background: rgba(255,92,122,.15); color: var(--critical); }}
  .band-high {{ background: rgba(255,176,32,.15); color: var(--high); }}
  .band-medium {{ background: rgba(240,225,74,.12); color: var(--medium); }}
  .band-low {{ background: rgba(62,207,142,.12); color: var(--low); }}
  .bar-row {{
    display: grid; grid-template-columns: 140px 1fr 90px; gap: .6rem; align-items: center; margin-bottom: .45rem;
  }}
  .bar-label {{ font-size: .82rem; color: var(--muted); }}
  .bar-track {{
    height: 10px; background: var(--panel2); border-radius: 999px; overflow: hidden; border: 1px solid var(--border);
  }}
  .bar-fill {{ height: 100%; background: linear-gradient(90deg, var(--accent), var(--accent2)); border-radius: 999px; }}
  .bar-val {{ font-family: var(--mono); font-size: .75rem; color: var(--muted); text-align: right; }}
  .tabs {{ display: flex; gap: .4rem; flex-wrap: wrap; margin-bottom: .8rem; }}
  .tab {{
    background: var(--panel2); border: 1px solid var(--border); color: var(--muted);
    border-radius: 999px; padding: .4rem .85rem; cursor: pointer; font: inherit; font-size: .85rem;
  }}
  .tab.active {{ color: var(--text); border-color: var(--accent); background: rgba(91,157,255,.12); }}
  .panel {{ display: none; }}
  .panel.active {{ display: block; }}
  tr.hidden {{ display: none; }}
  .legend {{ display: flex; flex-wrap: wrap; gap: .5rem; margin-bottom: .8rem; }}
  footer {{ padding: 1.5rem; color: var(--muted); font-size: .8rem; border-top: 1px solid var(--border); }}
</style>
</head>
<body>
<header>
  <div class="wrap">
    <h1>Ease of Change — Hotspots</h1>
    <div class="sub">Score = commits in window × current LOC. Higher = harder change surface.</div>
    <div class="meta-row">
      <span class="chip">Generated <strong>{escape(meta['generated'])}</strong></span>
      <span class="chip">Branch <strong>{escape(str(meta.get('branch', '')))}</strong></span>
      <span class="chip">HEAD <strong>{escape(str(meta.get('head', '')))}</strong></span>
      <span class="chip">Window <strong>{meta.get('days', 90)}d</strong></span>
      <span class="chip">Commits <strong>{fmt(int(meta.get('commits_window', 0)))}</strong></span>
    </div>
  </div>
</header>
<main>
  <div class="grid">
    <div class="stat critical">
      <div class="label">Critical (top 50)</div>
      <div class="value">{crit}</div>
      <div class="hint">score ≥15k, LOC ≥2k, or high churn×size</div>
    </div>
    <div class="stat high">
      <div class="label">High (top 50)</div>
      <div class="value">{high}</div>
      <div class="hint">next band down</div>
    </div>
    <div class="stat">
      <div class="label">God files</div>
      <div class="value">{len(god)}</div>
      <div class="hint">over size budgets</div>
    </div>
    <div class="stat ok">
      <div class="label">Tracked rows</div>
      <div class="value">{fmt(int(meta.get('row_count', 0)))}</div>
      <div class="hint">files with meaningful churn/size</div>
    </div>
  </div>

  <section>
    <h2>Domain blast surface</h2>
    <p class="desc">Sum of hotspot scores by domain (working set).</p>
    {''.join(bars) if bars else '<p class="desc">No domain scores.</p>'}
  </section>
  {tenancy_block}
  <section>
    <h2>Hotspot tables</h2>
    <p class="desc"><strong>score = git commits ({meta.get('days', 90)}d) × lines of code</strong></p>
    <div class="legend">
      <span class="band band-critical">critical</span>
      <span class="band band-high">high</span>
      <span class="band band-medium">medium</span>
      <span class="band band-low">low</span>
    </div>
    <div class="tabs" role="tablist">
      <button class="tab active" data-tab="score">Top by score</button>
      <button class="tab" data-tab="churn">Top by churn</button>
      <button class="tab" data-tab="loc">Top by size</button>
      <button class="tab" data-tab="god">God files</button>
    </div>
    <div class="toolbar">
      <input type="search" id="q" placeholder="Filter by path…" />
      <select id="domainFilter"><option value="">All domains</option>{domain_opts}</select>
      <select id="bandFilter">
        <option value="">All risk bands</option>
        <option value="critical">Critical</option>
        <option value="high">High</option>
        <option value="medium">Medium</option>
        <option value="low">Low</option>
      </select>
      <select id="kindFilter">
        <option value="">All kinds (god tab)</option>
        <option value="service">service</option>
        <option value="controller">controller</option>
        <option value="vue">vue</option>
        <option value="model">model</option>
      </select>
    </div>
    <div id="panel-score" class="panel active">
      <div class="table-wrap"><table>
        <thead><tr><th>#</th><th>Path</th><th>Domain</th><th>Churn</th><th>LOC</th><th>Score</th><th>Risk</th></tr></thead>
        <tbody>{rows_html(top_score)}</tbody>
      </table></div>
    </div>
    <div id="panel-churn" class="panel">
      <div class="table-wrap"><table>
        <thead><tr><th>#</th><th>Path</th><th>Domain</th><th>Churn</th><th>LOC</th><th>Score</th><th>Risk</th></tr></thead>
        <tbody>{rows_html(top_churn)}</tbody>
      </table></div>
    </div>
    <div id="panel-loc" class="panel">
      <div class="table-wrap"><table>
        <thead><tr><th>#</th><th>Path</th><th>Domain</th><th>Churn</th><th>LOC</th><th>Score</th><th>Risk</th></tr></thead>
        <tbody>{rows_html(top_loc)}</tbody>
      </table></div>
    </div>
    <div id="panel-god" class="panel">
      <div class="table-wrap"><table>
        <thead><tr><th>#</th><th>Path</th><th>Kind</th><th>LOC</th><th>Churn</th><th>Score</th><th>Risk</th></tr></thead>
        <tbody>{rows_html(god, with_kind=True)}</tbody>
      </table></div>
    </div>
  </section>
  <section>
    <h2>Formula</h2>
    <p class="desc">score = commits_touching_file × current_LOC. Critical: score ≥15k OR LOC ≥2k OR (churn ≥10 and LOC ≥800). Use with PEI catalog scoring from the ease-of-change skill.</p>
  </section>
</main>
<footer><div class="wrap">ease-of-change skill · self-contained HTML · regenerate via scripts/measure_hotspots.py</div></footer>
<script>
(function () {{
  const tabs = document.querySelectorAll('.tab');
  const panels = {{
    score: document.getElementById('panel-score'),
    churn: document.getElementById('panel-churn'),
    loc: document.getElementById('panel-loc'),
    god: document.getElementById('panel-god'),
  }};
  let active = 'score';
  tabs.forEach(btn => {{
    btn.addEventListener('click', () => {{
      active = btn.dataset.tab;
      tabs.forEach(t => t.classList.toggle('active', t === btn));
      Object.entries(panels).forEach(([k, el]) => el.classList.toggle('active', k === active));
      applyFilters();
    }});
  }});
  const q = document.getElementById('q');
  const domainFilter = document.getElementById('domainFilter');
  const bandFilter = document.getElementById('bandFilter');
  const kindFilter = document.getElementById('kindFilter');
  function applyFilters() {{
    const query = (q.value || '').toLowerCase().trim();
    const domain = domainFilter.value;
    const band = bandFilter.value;
    const kind = kindFilter.value;
    const table = panels[active].querySelector('tbody');
    if (!table) return;
    table.querySelectorAll('tr').forEach(tr => {{
      const path = tr.dataset.path || '';
      const d = tr.dataset.domain || '';
      const b = tr.dataset.band || '';
      const k = tr.dataset.kind || '';
      let show = true;
      if (query && !path.includes(query)) show = false;
      if (domain && d !== domain) show = false;
      if (band && b !== band) show = false;
      if (active === 'god' && kind && k !== kind) show = false;
      tr.classList.toggle('hidden', !show);
    }});
  }}
  [q, domainFilter, bandFilter, kindFilter].forEach(el => {{
    el.addEventListener('input', applyFilters);
    el.addEventListener('change', applyFilters);
  }});
}})();
</script>
</body>
</html>
"""


def main() -> int:
    ap = argparse.ArgumentParser(description="Measure ease-of-change hotspots (churn × LOC)")
    ap.add_argument("--repo", default=".", help="Git repository root")
    ap.add_argument("--days", type=int, default=90, help="Churn window in days")
    ap.add_argument("--out", default="docs/reports", help="Output directory (relative to repo or absolute)")
    ap.add_argument(
        "--roots",
        nargs="*",
        default=["app", "resources/js", "resources", "src", "lib", "routes", "tests", "packages"],
        help="Path roots passed to git log",
    )
    args = ap.parse_args()

    repo = Path(args.repo).resolve()
    if not (repo / ".git").exists():
        # worktree / submodule: still allow if git works
        try:
            run(["git", "rev-parse", "--show-toplevel"], repo)
        except RuntimeError:
            print(f"error: not a git repo: {repo}", file=sys.stderr)
            return 1

    existing_roots = [r for r in args.roots if (repo / r).exists()]
    if not existing_roots:
        existing_roots = ["."]

    churn = git_churn(repo, args.days, existing_roots)
    rows = collect_rows(repo, churn)
    god = collect_god(repo, churn)

    for r in rows:
        r["band"] = risk_band(r["score"], r["loc"], r["churn"])

    top_score = rows[:50]
    top_churn = sorted(rows, key=lambda r: (-r["churn"], -r["loc"]))[:40]
    top_loc = sorted(rows, key=lambda r: -r["loc"])[:40]

    dom_scores: Counter[str] = Counter()
    for r in rows[:200]:
        dom_scores[r["domain"]] += r["score"]

    try:
        commits = int(run(["git", "rev-list", "--count", f"--since={args.days} days ago", "HEAD"], repo).strip() or "0")
    except RuntimeError:
        commits = 0
    head = run(["git", "rev-parse", "--short", "HEAD"], repo).strip()
    branch = run(["git", "branch", "--show-current"], repo).strip()

    meta: dict[str, Any] = {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "days": args.days,
        "commits_window": commits,
        "head": head,
        "branch": branch,
        "row_count": len(rows),
        "god_count": len(god),
        "services_over_budget": sum(1 for g in god if g["kind"] == "service"),
        "controllers_over_budget": sum(1 for g in god if g["kind"] == "controller"),
        "vue_over_budget": sum(1 for g in god if g["kind"] == "vue"),
        "models_over_budget": sum(1 for g in god if g["kind"] == "model"),
        "tenancy": tenancy_signals(repo),
        "roots": existing_roots,
    }

    data = {
        "meta": meta,
        "top_score": top_score,
        "top_churn": top_churn,
        "top_loc": top_loc,
        "god": god,
        "domain_scores": dict(dom_scores),
    }

    out_dir = Path(args.out)
    if not out_dir.is_absolute():
        out_dir = repo / out_dir
    out_dir.mkdir(parents=True, exist_ok=True)

    json_path = out_dir / "ease-of-change-hotspots.json"
    html_path = out_dir / "ease-of-change-hotspots.html"
    json_path.write_text(json.dumps(data, indent=2))
    html_path.write_text(render_html(data))

    print(f"Wrote {json_path}")
    print(f"Wrote {html_path}")
    print(f"rows={len(rows)} god={len(god)} commits_{args.days}d={commits}")
    print("top5_score:")
    for r in top_score[:5]:
        print(f"  {r['score']:8d}  churn={r['churn']:3d}  loc={r['loc']:5d}  {r['path']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""Read-only telemetry collector for Foundry watch ticks.

Inspects local foundryd process/API/log, ~/.local/share/foundry/store.sqlite
(strictly ?mode=ro), and GitHub PRs/issues on the target repo. Never mutates
the store, daemon, or local git working tree.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sqlite3
import subprocess
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ANSI_RE = re.compile(r"\x1b\[[0-9;]*[a-zA-Z]")

DEFAULT_API = "http://127.0.0.1:7433"
DEFAULT_STORE = Path.home() / ".local/share/foundry/store.sqlite"
DEFAULT_LOG = Path.home() / "Library/Logs/foundry/foundryd.log"
DEFAULT_REPO = "original-solutions/foundry"
DEFAULT_CHECKOUT = Path.home() / "EA/projects/foundry"

LOG_KEYWORDS = (
    "error",
    "warn",
    "panic",
    "stuck",
    "conflict",
    "timeout",
    "fail",
    "deadlock",
    "oom",
)

ANOMALY_KEYWORDS = (
    "stuck",
    "needs-info",
    "needs_info",
    "fail",
    "conflict",
    "gate_sent_back",
    "gate_cleanup_failed",
    "review-no-progress",
    "review-rounds-spent",
    "timeout",
    "error",
)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def http_json(url: str, timeout: float = 5.0) -> Any:
    try:
        with urllib.request.urlopen(url, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8", "replace"))
    except Exception as exc:
        return {"_error": str(exc)}


def local_daemons() -> list[dict[str, Any]]:
    try:
        out = subprocess.check_output(["ps", "-Ao", "pid,rss,comm"], text=True)
    except Exception as exc:
        return [{"_error": str(exc)}]
    found = []
    for line in out.splitlines():
        if "foundryd" in line:
            parts = line.strip().split(None, 2)
            if len(parts) == 3 and parts[0].isdigit():
                found.append(
                    {
                        "pid": int(parts[0]),
                        "rss_kb": int(parts[1]),
                        "rss_mb": round(int(parts[1]) / 1024.0, 1),
                        "comm": parts[2],
                    }
                )
    return found


def read_log_delta(log_path: Path, offset: int, max_lines: int = 30) -> dict[str, Any]:
    if not log_path.exists():
        return {"exists": False, "path": str(log_path)}
    size = log_path.stat().st_size
    reset = False
    start = offset
    if offset < 0 or size < offset:
        reset = True
        start = max(0, size - 65536)
    new_bytes = max(0, size - start)
    notable: list[str] = []
    total_lines = 0
    if size > start:
        with log_path.open("rb") as fh:
            fh.seek(start)
            chunk = fh.read().decode("utf-8", "replace")
        lines = chunk.splitlines()
        total_lines = len(lines)
        for line in lines:
            clean = ANSI_RE.sub("", line)
            low = clean.lower()
            if any(k in low for k in LOG_KEYWORDS):
                notable.append(clean[:240])
    return {
        "exists": True,
        "path": str(log_path),
        "size": size,
        "delta_bytes": new_bytes,
        "log_reset": reset,
        "new_lines": total_lines,
        "notable_count": len(notable),
        "notable": notable[-max_lines:],
    }


def summarize_fleet(state: Any) -> dict[str, Any]:
    if not isinstance(state, dict) or "_error" in state:
        return {"error": state.get("_error") if isinstance(state, dict) else "bad state"}
    online_ids = set(state.get("online") or [])
    status_map = state.get("status") or {}
    proto_map = state.get("protocols") or {}
    acting = state.get("acting")

    samples: dict[str, tuple[int, dict[str, Any]]] = {}
    for rec in state.get("records") or []:
        if rec.get("kind") == "machine_sample" and not rec.get("deleted"):
            owner = rec.get("owner")
            ver = int(rec.get("version") or 0)
            prev = samples.get(owner)
            if owner and (prev is None or ver > prev[0]):
                samples[owner] = (ver, rec.get("body") or {})

    machines = []
    seen: set[str] = set()
    for m in (state.get("settings") or {}).get("machines") or []:
        mid = m.get("id")
        if not mid:
            continue
        seen.add(mid)
        sample = samples.get(mid, (0, {}))[1]
        free_mem = sample.get("free_memory")
        free_disk = sample.get("free_disk")
        load = sample.get("load_per_core")
        machines.append(
            {
                "name": m.get("name"),
                "id": mid,
                "online": mid in online_ids,
                "status": status_map.get(mid),
                "acting": mid == acting,
                "version": sample.get("version"),
                "protocol": proto_map.get(mid),
                "sessions": sample.get("sessions"),
                "load_per_core": round(load, 2) if isinstance(load, (int, float)) else None,
                "free_mem_gb": round(free_mem / (1024**3), 1) if isinstance(free_mem, (int, float)) else None,
                "free_disk_gb": round(free_disk / (1024**3), 1) if isinstance(free_disk, (int, float)) else None,
                "update_ready": sample.get("update_ready"),
                "update_refused": sample.get("update_refused"),
            }
        )
    return {
        "acting_coordinator": acting,
        "online_count": len(online_ids),
        "total_machines": len(machines),
        "machines": sorted(machines, key=lambda m: str(m.get("name") or m.get("id"))),
    }


def summarize_projects(factory: Any) -> list[dict[str, Any]]:
    if not isinstance(factory, dict) or "_error" in factory:
        return [{"error": factory.get("_error") if isinstance(factory, dict) else "bad factory"}]
    out = []
    for proj in factory.get("projects") or []:
        st = proj.get("status") or {}
        runs = []
        for r in st.get("runs") or []:
            parts = r.get("parts") or {}
            runs.append(
                {
                    "issue": parts.get("issue"),
                    "attempt": parts.get("attempt"),
                    "activity": r.get("activity"),
                    "gating": r.get("gating"),
                    "step": r.get("step"),
                    "pr": r.get("pr"),
                    "gate_attempt": r.get("gate_attempt"),
                    "gate_retries_used": r.get("gate_retries_used"),
                    "holds_slot": r.get("holds_slot"),
                    "holds_gate": r.get("holds_gate"),
                    "machine": r.get("machine"),
                    "reason": r.get("reason"),
                }
            )
        ready = st.get("ready") or []
        ready_unblocked = [
            {
                "issue": rd.get("issue"),
                "title": (rd.get("title") or "")[:90],
                "reason": rd.get("reason"),
            }
            for rd in ready
            if not rd.get("postponed") and not rd.get("blocked_by")
        ]
        fb = st.get("feedback_waiting") or []
        if runs or ready_unblocked or fb or st.get("idle"):
            out.append(
                {
                    "name": proj.get("name"),
                    "idle": st.get("idle"),
                    "runs": runs,
                    "ready_total": len(ready),
                    "ready_unblocked": ready_unblocked[:10],
                    "feedback_waiting": len(fb),
                }
            )
    return out


def query_store(store_path: Path, since: str, max_events: int = 80) -> dict[str, Any]:
    if not store_path.exists():
        return {"exists": False, "path": str(store_path)}
    uri = f"file:{store_path}?mode=ro"
    try:
        con = sqlite3.connect(uri, uri=True, timeout=5.0)
        cur = con.cursor()
        rows = cur.execute(
            """
            SELECT id,
                   json_extract(record, '$.body.ts') AS ts,
                   json_extract(record, '$.body.event') AS ev,
                   json_extract(record, '$.body.data') AS data,
                   json_extract(record, '$.body.cause') AS cause
            FROM factory_records
            WHERE kind = 'run_event'
              AND json_extract(record, '$.body.ts') >= ?
            ORDER BY ts ASC
            """,
            (since,),
        ).fetchall()
        con.close()
    except Exception as exc:
        return {"exists": True, "error": str(exc)}

    events = []
    anomalies = []
    for rid, ts, ev, data, cause in rows:
        run_key = str(rid).split("/", 1)[0]
        entry = {
            "ts": ts,
            "run": run_key,
            "event": ev,
            "data": str(data)[:160] if data is not None else None,
            "cause": str(cause)[:120] if cause is not None else None,
        }
        events.append(entry)
        blob = f"{ev} {data} {cause}".lower()
        if any(k in blob for k in ANOMALY_KEYWORDS):
            anomalies.append(entry)
    return {
        "exists": True,
        "event_count": len(events),
        "anomaly_count": len(anomalies),
        "anomalies": anomalies[-40:],
        "recent_events": events[-max_events:],
    }


def query_github(repo: str) -> dict[str, Any]:
    result: dict[str, Any] = {}
    try:
        prs_raw = subprocess.check_output(
            [
                "gh",
                "pr",
                "list",
                "-R",
                repo,
                "--state",
                "open",
                "--limit",
                "30",
                "--json",
                "number,title,isDraft,mergeable,headRefName,updatedAt,statusCheckRollup",
            ],
            text=True,
            stderr=subprocess.PIPE,
        )
        prs = json.loads(prs_raw)
        summarized = []
        for pr in prs:
            checks = pr.get("statusCheckRollup") or []
            failing = [
                c.get("name")
                for c in checks
                if c.get("conclusion") in ("FAILURE", "TIMED_OUT", "CANCELLED", "ACTION_REQUIRED")
            ]
            running = [
                c.get("name")
                for c in checks
                if c.get("status") in ("IN_PROGRESS", "QUEUED", "PENDING")
            ]
            passed = sum(1 for c in checks if c.get("conclusion") == "SUCCESS")
            summarized.append(
                {
                    "number": pr.get("number"),
                    "branch": pr.get("headRefName"),
                    "draft": pr.get("isDraft"),
                    "mergeable": pr.get("mergeable"),
                    "title": pr.get("title"),
                    "checks": {"passed": passed, "running": running, "failing": failing},
                }
            )
        result["open_prs"] = summarized
    except Exception as exc:
        result["open_prs_error"] = str(exc)

    try:
        issues_raw = subprocess.check_output(
            [
                "gh",
                "issue",
                "list",
                "-R",
                repo,
                "--state",
                "open",
                "--label",
                "factory:stuck",
                "--limit",
                "20",
                "--json",
                "number,title,updatedAt",
            ],
            text=True,
            stderr=subprocess.PIPE,
        )
        result["stuck_issues"] = json.loads(issues_raw)
    except Exception as exc:
        result["stuck_issues_error"] = str(exc)

    try:
        ni_raw = subprocess.check_output(
            [
                "gh",
                "issue",
                "list",
                "-R",
                repo,
                "--state",
                "open",
                "--label",
                "factory:needs-info",
                "--limit",
                "20",
                "--json",
                "number,title,updatedAt",
            ],
            text=True,
            stderr=subprocess.PIPE,
        )
        result["needs_info_issues"] = json.loads(ni_raw)
    except Exception as exc:
        result["needs_info_issues_error"] = str(exc)

    return result


def fetch_origin(checkout: Path) -> dict[str, Any]:
    if not checkout.exists():
        return {"exists": False, "path": str(checkout)}
    try:
        subprocess.check_call(
            ["git", "-C", str(checkout), "fetch", "origin", "--quiet"],
            stderr=subprocess.PIPE,
        )
        head = subprocess.check_output(
            ["git", "-C", str(checkout), "rev-parse", "--short", "origin/main"],
            text=True,
        ).strip()
        return {"exists": True, "origin_main": head}
    except Exception as exc:
        return {"exists": True, "error": str(exc)}


def run_check(args: argparse.Namespace) -> int:
    attn = http_json(f"{args.api}/api/attention")
    store_ok = Path(args.store).exists()
    if store_ok:
        try:
            con = sqlite3.connect(f"file:{args.store}?mode=ro", uri=True, timeout=3.0)
            con.execute("SELECT 1 FROM factory_records LIMIT 1").fetchone()
            con.close()
        except Exception as exc:
            store_ok = False
            store_err = str(exc)
        else:
            store_err = None
    else:
        store_err = "file not found"

    out = {
        "checked_at_utc": utc_now_iso(),
        "daemons": local_daemons(),
        "api_reachable": not (isinstance(attn, dict) and "_error" in attn),
        "api_error": attn.get("_error") if isinstance(attn, dict) else None,
        "store_readable": store_ok,
        "store_error": store_err,
        "log_exists": Path(args.log).exists(),
        "checkout_exists": Path(args.checkout).exists(),
    }
    print(json.dumps(out, indent=2))
    return 0 if (out["api_reachable"] and out["store_readable"]) else 1


def main() -> int:
    parser = argparse.ArgumentParser(description="Read-only Foundry fleet telemetry collector.")
    parser.add_argument("--check", action="store_true", help="Verify local daemon, store, log, and checkout.")
    parser.add_argument("--since", default="1970-01-01T00:00:00Z", help="ISO-8601 UTC lower bound for run_event rows.")
    parser.add_argument("--log-offset", type=int, default=0, help="Byte offset into foundryd.log.")
    parser.add_argument("--api", default=DEFAULT_API, help="Local foundryd HTTP base URL.")
    parser.add_argument("--store", default=str(DEFAULT_STORE), help="Path to Foundry store.sqlite.")
    parser.add_argument("--log", default=str(DEFAULT_LOG), help="Path to foundryd.log.")
    parser.add_argument("--repo", default=DEFAULT_REPO, help="Target GitHub OWNER/REPO.")
    parser.add_argument("--checkout", default=str(DEFAULT_CHECKOUT), help="Local Foundry git checkout (read-only fetch).")
    parser.add_argument("--skip-fetch", action="store_true", help="Skip git fetch origin.")
    args = parser.parse_args()

    if args.check:
        return run_check(args)

    state = http_json(f"{args.api}/api/state")
    factory = http_json(f"{args.api}/api/factory")
    attention = http_json(f"{args.api}/api/attention")

    payload = {
        "checked_at_utc": utc_now_iso(),
        "daemon": {
            "processes": local_daemons(),
            "log": read_log_delta(Path(args.log), args.log_offset),
        },
        "fleet": summarize_fleet(state),
        "attention": attention,
        "projects": summarize_projects(factory),
        "store": query_store(Path(args.store), args.since),
        "github": query_github(args.repo),
        "git": {"skipped": True} if args.skip_fetch else fetch_origin(Path(args.checkout)),
    }
    print(json.dumps(payload, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())

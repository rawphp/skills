#!/usr/bin/env bash
# Verify a bold-ux-loop round before the next one starts.
# Usage: verify.sh <worktree> <log.md> <round N> <app URL that should answer 200>
# Passes when the tree is clean, LOG.md has N round entries, the app answers and
# capture.mjs has shot this commit (<loop>/frames/<sha>/, for the timeline viewer).
# Prints the commit count over origin/main and the head commit for the orchestrator to compare,
# then the active ccusage block (cost only; the plan percentage is not available here).
set -uo pipefail
worktree="$1"; log="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"; round="$3"; url="$4"

cd "$worktree" || { echo "FAIL no worktree: $worktree"; exit 1; }
commits=$(git rev-list --count origin/main..HEAD)
dirty=$(git status --porcelain | wc -l | tr -d ' ')
entries=$(grep -cE '^## [0-9]+' "$log" || true)
app=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$url")
frames=$(find "$(dirname "$log")/frames/$(git rev-parse HEAD)" -name '*.png' 2>/dev/null | wc -l | tr -d ' ')
head=$(git log -1 --format='%h %s' | cut -c1-100)

echo "round=$round log_entries=$entries dirty=$dirty app=$app frames=$frames commits_over_main=$commits head=$head"

npm_config_registry=https://registry.npmjs.org npx -y ccusage@latest blocks --active --json 2>/dev/null \
  | python3 -c 'import json,sys;b=json.load(sys.stdin)["blocks"][0];print("usage_block",b["startTime"],"cost_usd",round(b["costUSD"]),"remaining_min",b.get("projection",{}).get("remainingMinutes"))' 2>/dev/null \
  || echo "usage unavailable"

if [ "$dirty" != 0 ] || [ "$entries" != "$round" ] || [ "$app" != 200 ] || [ "$frames" = 0 ]; then
  echo "FAIL"; exit 1
fi
echo "PASS"

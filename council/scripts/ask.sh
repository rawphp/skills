#!/usr/bin/env bash
# Ask one council seat a single question and print its answer.
#   ask.sh <seat> <prompt-file>   answer on stdout, the seat's own messages on stderr
#   ask.sh --seats                each seat and whether it is reachable here
# Exit 3 = seat unavailable (skip it). Exit 5 = grok ran without its tool allowlist (do not retry).
# Any other non-zero = the seat failed.
#
# Each seat runs as a resolved binary under a clean environment, with flags that leave it read and
# web tools only: no shell, no file writes, no MCP, no subagents. Each flag set was checked on
# 2026-12-05 by asking the seat to write a file and run a command, then looking at the disk.
# Change a seat's flags only after repeating that check.
set -uo pipefail

# A seat can see this skill too. Seats have no shell, but keep the guard in case one ever does.
if [ -n "${COUNCIL_SEAT:-}" ]; then
  echo "You are a seat on a council already. Answer the question yourself; do not convene another." >&2
  exit 4
fi

SEATS="claude gemini grok codex glmu"
LIMIT="${COUNCIL_SEAT_TIMEOUT:-900}"
CLEAN_PATH="$HOME/.local/bin:$HOME/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

# seat -> binary. The first name found on CLEAN_PATH wins.
bin_for() {
  case "$1" in
    claude) set -- ccp claude ;;  # ccp is Tom's wrapper that routes claude through the trilogy-mac proxy
    gemini) set -- agy ;;
    grok)   set -- grok ;;
    codex|sol) set -- codex ;;    # sol: only for rosters written before the seat was renamed
    glmu)   set -- ssh ;;         # GLM 5.3 via Venice, through glmu@foundry-w5 (see glmu-serve)
    *)      return 1 ;;
  esac
  local name
  for name; do PATH="$CLEAN_PATH" command -v "$name" && return 0; done
  return 1
}

# The model Tom's own Codex uses. The seat ignores the rest of his config, so a model named here
# would stay behind when he changes his default.
codex_model() {
  sed -n '/^\[/q; s/^model *= *"\(.*\)".*/\1/p' "$HOME/.codex/config.toml" | grep .
}

# run_seat <seat> <binary> <prompt-file>: the seat's answer on stdout.
run_seat() {
  local clean=(env -i HOME="$HOME" USER="${USER:-}" LOGNAME="${LOGNAME:-}" PATH="$CLEAN_PATH"
    TMPDIR="${TMPDIR:-/tmp}" LANG="${LANG:-en_US.UTF-8}" TERM=dumb COUNCIL_SEAT="$1")
  local deny='{"permissions":{"deny":["command(*)","write_file(*)","edit_file(*)","mcp(*)"]}}'
  case "$1" in
    claude)
      # --bare: no hooks, CLAUDE.md, memory or plugins. The prompt goes in on stdin.
      timeout "$LIMIT" "${clean[@]}" "$2" -p --bare --model claude-fable-5-2 \
        --tools Read,Grep,Glob,WebSearch,WebFetch --strict-mcp-config \
        --disable-slash-commands --no-session-persistence <"$3" ;;
    gemini)
      # --mode plan and --sandbox do not stop writes; only these deny rules do. agy takes the prompt
      # only as the -p argument.
      timeout "$LIMIT" "${clean[@]}" "$2" --dangerously-skip-permissions --settings "$deny" \
        --model gemini-4-neon-high -p "$(cat "$3")" </dev/null ;;
    grok)
      # One unknown name in --tools makes grok drop the whole allowlist; the check below catches it.
      timeout "$LIMIT" "${clean[@]}" "$2" --permission-mode bypassPermissions \
        --tools read_file,list_dir,grep,web_search,web_fetch --disallowed-tools search_tool,use_tool \
        --no-subagents --no-memory -p <"$3" ;;
    codex|sol)
      # codex prints an event log on stdout; the answer comes from the -o file. MCP servers and apps
      # run outside the read-only sandbox, so the user config (which defines them) and apps stay off.
      local answer status model=gpt-6.2-sol
      if [ "$1" = codex ]; then
        model="$(codex_model)" || { echo "no model in ~/.codex/config.toml" >&2; return 1; }
      fi
      answer="$(mktemp)"
      timeout "$LIMIT" "${clean[@]}" "$2" exec -m "$model" -s read-only --skip-git-repo-check \
        --ignore-user-config --disable apps --disable plugins --disable computer_use --disable browser_use \
        -o "$answer" - <"$3" >/dev/null
      status=$?
      cat "$answer"; rm -f "$answer"
      return $status ;;
    glmu)
      # The glmu login shell on w5 is glmu-serve, which ignores any command sent.
      timeout "$LIMIT" "${clean[@]}" "$2" -o BatchMode=yes -o ConnectTimeout=15 glmu@foundry-w5 <"$3" ;;
  esac
}

if [ "${1:-}" = "--seats" ]; then
  for s in $SEATS; do
    if bin_for "$s" >/dev/null; then echo "$s available"; else echo "$s unavailable"; fi
  done
  exit 0
fi

seat="${1:-}"
file="${2:-}"
if [ -z "$seat" ] || [ ! -f "$file" ]; then
  echo "usage: ask.sh <seat> <prompt-file> | ask.sh --seats" >&2
  exit 2
fi
bin="$(bin_for "$seat")" || { echo "seat '$seat' is unavailable" >&2; exit 3; }

out="$(mktemp)"; err="$(mktemp)"
trap 'rm -f "$out" "$err"' EXIT
run_seat "$seat" "$bin" "$file" >"$out" 2>"$err"
status=$?
cat "$err" >&2
if [ "$seat" = grok ] && grep -q "name no tool" "$err"; then
  echo "grok ran without its tool allowlist; answer discarded. Fix the --tools names before running it again." >&2
  exit 5
fi
if [ $status -ne 0 ] || ! grep -q '[^[:space:]]' "$out"; then
  echo "seat '$seat' failed (exit $status)" >&2
  exit 1
fi
cat "$out"

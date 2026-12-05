#!/usr/bin/env bash
# Ask one council seat a single question and print its answer.
#   ask.sh <seat> <prompt-file>     answer on stdout, CLI noise on stderr
#   ask.sh --seats                  list each seat and whether it is reachable
# Exit 3 = seat unavailable (skip it). Any other non-zero = the seat failed.
set -uo pipefail

# A seat can see this skill too. Without this guard a seat that reads a brief
# about "the council" convenes its own, and that one does the same.
if [ -n "${COUNCIL_SEAT:-}" ]; then
  echo "You are a seat on a council already. Answer the question yourself; do not convene another." >&2
  exit 4
fi

# seat -> shell command. Each one is an alias from the user's zsh config,
# so it runs through an interactive zsh. An empty command means "no seat yet".
seat_cmd() {
  case "$1" in
    claude) echo "ccp --model claude-fable-5-2" ;;
    gemini) echo "gemini --model gemini-4-neon-high" ;;
    grok)   echo "g" ;;
    sol)    echo "codex exec -m gpt-6.2-sol" ;;   # OpenAI, through the Codex CLI. Called below, not with -p.
    glmu)   echo "glmu" ;;   # GLM via Hermes on foundry-w5 (scripts/glmu, linked by install.sh)
    *)      return 1 ;;
  esac
}
SEATS="claude gemini grok sol glmu"

reachable() {
  local cmd
  cmd="$(seat_cmd "$1")" || return 1
  [ -n "$cmd" ] && zsh -ic "whence ${cmd%% *}" >/dev/null 2>&1
}

if [ "${1:-}" = "--seats" ]; then
  for s in $SEATS; do
    if reachable "$s"; then echo "$s available"; else echo "$s unavailable"; fi
  done
  exit 0
fi

seat="${1:-}"
file="${2:-}"
if [ -z "$seat" ] || [ ! -f "$file" ]; then
  echo "usage: ask.sh <seat> <prompt-file> | ask.sh --seats" >&2
  exit 2
fi
if ! reachable "$seat"; then
  echo "seat '$seat' is unavailable" >&2
  exit 3
fi

cmd="$(seat_cmd "$seat")"
if [ "$seat" = "sol" ]; then
  # codex prints an event log on stdout and takes -p as a profile: read-only sandbox, prompt on
  # stdin, answer from the -o file.
  answer="$(mktemp /tmp/council-sol.XXXXXX)"
  COUNCIL_SEAT="$seat" zsh -ic "$cmd -s read-only --skip-git-repo-check -o \"$answer\" -" <"$file" >/dev/null
  status=$?
  out="$(cat "$answer")"
  rm -f "$answer"
else
  out="$(COUNCIL_SEAT="$seat" PROMPT_FILE="$file" zsh -ic "$cmd -p \"\$(cat \"\$PROMPT_FILE\")\"" </dev/null)"
  status=$?
fi
# A case pattern, not ${out//[[:space:]]/}: bash 3.2 runs that in cubic time (32 s on 8 KB).
blank=yes; case "$out" in *[![:space:]]*) blank=no ;; esac
if [ $status -ne 0 ] || [ $blank = yes ]; then
  echo "seat '$seat' failed (exit $status, empty=$([ -z "$out" ] && echo yes || echo no))" >&2
  exit 1
fi
printf '%s\n' "$out"

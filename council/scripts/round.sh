#!/usr/bin/env bash
# Run one council round: every seat in parallel, one retry for a seat that fails.
#   round.sh <run-dir> 1            every seat answers <run-dir>/brief.md
#   round.sh <run-dir> <n> [final]  negotiation round n (n >= 2)
# A negotiation prompt holds the brief, every seat's latest answer as Advisor 1..k (numbered by
# roster order, models hidden), the seat's own number, every chair's notes file so far
# (<run-dir>/r2-notes.md .. r<n>-notes.md), and the instruction. Writes r<n>-<seat>.prompt.md, r<n>-<seat>.md (answer), r<n>-<seat>.err,
# and one line per seat to r<n>.status. The roster is fixed in <run-dir>/seats at round 1.
set -u
here="$(cd "$(dirname "$0")" && pwd)"
RUN="${1:?usage: round.sh <run-dir> <round> [final]}"
N="${2:?usage: round.sh <run-dir> <round> [final]}"
FINAL="${3:-}"
[ -f "$RUN/brief.md" ] || { echo "round.sh: no $RUN/brief.md" >&2; exit 2; }
command -v timeout >/dev/null || { echo "round.sh: needs the timeout command" >&2; exit 2; }

if [ ! -s "$RUN/seats" ]; then
  "$here/ask.sh" --seats | awk '$2 == "available" { print $1 }' > "$RUN/seats"
fi
seats="$(cat "$RUN/seats")"
if [ "$(grep -c . "$RUN/seats")" -lt 2 ]; then
  echo "round.sh: fewer than two seats are available; one model is not a council" >&2; exit 2
fi

# latest <seat>: the seat's newest answer from an earlier round.
latest() {
  local r=$((N - 1))
  while [ $r -ge 1 ]; do
    if [ -s "$RUN/r$r-$1.md" ]; then echo "$RUN/r$r-$1.md"; return 0; fi
    r=$((r - 1))
  done
  return 1
}

instruction() {
  if [ "$N" -ge 3 ]; then
    [ "$FINAL" = final ] && printf 'This is the final round. '
    printf 'Check each BLOCKING item against the text printed under that advisor above, not earlier positions.\n\n'
  elif [ "$FINAL" = final ]; then
    printf 'This is the final round.\n\n'
  fi
  cat <<'EOF'
These are the current positions of the council, yours among them. Say where another advisor has changed your mind and why. Say what you still hold and what evidence would move you. Then give your revised position in full, as CHANGE / OPTIONAL / NEW lists against your last one. Agree only where you are persuaded: a real objection is worth more than a quick yes. End with two lines:
`POSITION: <your recommendation in one sentence; if the brief lists lettered options, start with the letter>`
`BLOCKING: none` or `BLOCKING: <what you cannot accept in the other positions>`
BLOCKING means something in another advisor's position above that you cannot accept. Name it only if that advisor's text above actually contains it. Problems you still want fixed that nobody is proposing belong in your CHANGE list.

You are one advisor answering alone. Give your own answer. Do not consult other models, start subagents or run any skill.
Advise only. Do not create, edit or delete any file, and do not run commands that change anything.
EOF
}

build_prompt() {  # build_prompt <seat> <own-number>
  cat "$RUN/brief.md"
  printf '\n\n# Current positions of the council\n'
  local i=0 s f
  for s in $seats; do
    i=$((i + 1))
    f="$(latest "$s")" || continue
    printf '\n## Advisor %d\n\n' "$i"
    cat "$f"
    printf '\n'
  done
  if latest "$1" >/dev/null; then
    printf '\n# Your last position\n\nYour last position is Advisor %d.\n\n' "$2"
  else
    printf '\n# Your last position\n\nYou gave no answer last round. Read the positions above and give yours.\n\n'
  fi
  local r
  for r in $(seq 2 "$N"); do
    if [ -s "$RUN/r$r-notes.md" ]; then
      printf '# Chair'"'"'s notes before round %d (evidence, not a vote)\n\n' "$r"
      cat "$RUN/r$r-notes.md"
      printf '\n\n'
    fi
  done
  printf '# Round %d\n\n' "$N"
  instruction
}

: > "$RUN/r$N.status"
i=0
for seat in $seats; do
  i=$((i + 1))
  if [ "$N" -eq 1 ]; then
    prompt="$RUN/brief.md"
  else
    prompt="$RUN/r$N-$seat.prompt.md"
    build_prompt "$seat" "$i" > "$prompt"
  fi
  (
    ans="$RUN/r$N-$seat.md"; err="$RUN/r$N-$seat.err"
    "$here/ask.sh" "$seat" "$prompt" > "$ans" 2> "$err"; st=$?
    if [ $st -ne 0 ] && [ $st -ne 3 ] && [ $st -ne 5 ]; then
      "$here/ask.sh" "$seat" "$prompt" > "$ans" 2>> "$err"; st=$?
      tries=2
    else
      tries=1
    fi
    [ $st -eq 0 ] || : > "$ans"
    pos=no; grep -q 'POSITION:' "$ans" && grep -q 'BLOCKING:' "$ans" && pos=yes
    echo "$seat exit=$st tries=$tries bytes=$(wc -c < "$ans" | tr -d ' ') position=$pos" >> "$RUN/r$N.status"
  ) &
done
wait
cat "$RUN/r$N.status"

#!/usr/bin/env bash
set -euo pipefail

# Installs ease-of-change into the active skills hub (~/.agents/skills).
# Default: symlink (live dev from ~/EA/skills). Use --copy for a snapshot.

SKILL_NAME="ease-of-change"
SOURCE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HUB="${AGENTS_SKILLS_HUB:-$HOME/.agents/skills}"
MODE="symlink"  # symlink | copy | uninstall

usage() {
  cat <<EOF
Usage: $0 [--symlink] [--copy] [--uninstall] [-h]

Installs '${SKILL_NAME}' into the skills hub:
  $HUB

Options:
  --symlink     Symlink from this dir (default; live edits under ~/EA/skills)
  --copy        Copy snapshot into the hub
  --uninstall   Remove the skill from the hub
  -h, --help    Show help
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --symlink)   MODE="symlink" ;;
    --copy)      MODE="copy" ;;
    --uninstall) MODE="uninstall" ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Error: unknown argument '$1'" >&2; usage; exit 1 ;;
  esac
  shift
done

target="$HUB/$SKILL_NAME"
backups_dir="$HUB/.backups"

if [ "$MODE" = "uninstall" ]; then
  if [ -e "$target" ] || [ -L "$target" ]; then
    rm -rf "$target"
    echo "Removed $target"
  else
    echo "Nothing to uninstall at $target"
  fi
  exit 0
fi

mkdir -p "$HUB"

if [ -L "$target" ]; then
  rm -f "$target"
elif [ -e "$target" ]; then
  mkdir -p "$backups_dir"
  dest="$backups_dir/$SKILL_NAME.bak.$(date +%s)"
  mv "$target" "$dest"
  echo "Backed up previous install to $dest"
fi

if [ "$MODE" = "symlink" ]; then
  ln -s "$SOURCE_DIR" "$target"
  echo "Symlinked $target -> $SOURCE_DIR (skills hub)"
else
  mkdir -p "$target"
  cp -R "$SOURCE_DIR/." "$target/"
  rm -rf "$target/.git"
  echo "Installed (copy) to $target (skills hub)"
fi

echo "Done. Invoke: /ease-of-change test | /ease-of-change fix"

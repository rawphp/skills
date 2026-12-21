#!/usr/bin/env python3
"""Sends a decisions file to MyPick through the capabilities CLI.

    send.py decisions.json --to someone@example.com [--profile mypick] [--images-dir DIR] [--only d1,d2] [--dry-run]

Refuses a decision the decider could not place or picture: no `source`, an option with no picture and no
`no_pictures` reason, or tracker numbers and pixel values in the card text with no `allow_jargon` reason.

Prints "key: decision <id> is <status>" per decision. Safe to re-run: each decision keeps its request_id and
upload ids in <decisions>.state.json, so a retry returns the decision that exists instead of making a second.
"""

import argparse
import base64
import json
import os
import re
import subprocess
import sys
import tempfile
import uuid
from pathlib import Path

TITLE_MAX, CONTEXT_MAX, LABEL_MAX, DESCRIPTION_MAX = 200, 5000, 120, 1000
OPTIONS_MAX, ATTACHMENTS_MAX, IMAGE_BYTES_MAX = 20, 10, 10 * 1024 * 1024
PRIORITIES = {"low", "normal", "high", "urgent"}
CONTEXT_AIM, REASON_MIN = 600, 15
# Text only the sender can read: tracker numbers ("#2501", "issue 2501", "PR 2543") and pixel values ("x=256", "77px").
JARGON = re.compile(r"#\d{2,}|\b(?:issue|ticket|pr|pull request)\s+#?\d+|\b\d+\s?px\b|\b[xy]=\d+", re.IGNORECASE)


def title_of(decision):
    """The title the decider sees: product and screen first, because it is the one line every option card repeats."""
    place = " · ".join(part for part in (decision.get("source", ""), decision.get("screen", "")) if part)
    return f"{place}: {decision.get('title', '')}" if place else decision.get("title", "")


def context_of(decision):
    """The context the decider sees, ending with why there are no pictures when there are none."""
    parts = [decision.get("context") or ""]
    if decision.get("no_pictures"):
        parts.append(f"No pictures: {decision['no_pictures']}")
    return "\n\n".join(part for part in parts if part)


def card_text(decision):
    texts = [title_of(decision), decision.get("context") or ""]
    for option in decision.get("options", []):
        texts += [option.get("label", ""), option.get("description") or ""]
    return "\n".join(texts)


def find(value, key):
    """The first value stored under `key` anywhere in a JSON envelope."""
    if isinstance(value, dict):
        if key in value:
            return value[key]
        value = list(value.values())
    if isinstance(value, list):
        for item in value:
            found = find(item, key)
            if found is not None:
                return found
    return None


def run(profile, name, payload, key):
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as handle:
        json.dump(payload, handle)
    try:
        done = subprocess.run(
            ["capabilities", f"--profile={profile}", "--json", "run", name, f"--input-file={handle.name}", f"--idempotency-key={key}"],
            capture_output=True,
            text=True,
        )
    finally:
        Path(handle.name).unlink()
    try:
        envelope = json.loads(done.stdout)
    except json.JSONDecodeError:
        sys.exit(f"{name} failed (exit {done.returncode}): {done.stdout[:400]} {done.stderr[:400]}")
    if done.returncode != 0 or envelope.get("ok") is False:
        sys.exit(f"{name} refused (exit {done.returncode}): {json.dumps(envelope.get('error', envelope))[:600]}")
    return envelope


def pictures_of(decision):
    return ([decision["compare"]] if decision.get("compare") else []) + [o["image"] for o in decision.get("options", []) if o.get("image")]


def save(state_file, state):
    """Write the state file whole or not at all, so a crash never leaves half a file."""
    temp = state_file.with_name(state_file.name + ".tmp")
    temp.write_text(json.dumps(state, indent=2))
    os.replace(temp, state_file)


def problems(decision, images):
    found = []
    if not decision.get("source", "").strip():
        found.append('needs "source": the product name the decider knows it by')
    if not decision.get("title"):
        found.append("needs a title")
    elif len(title_of(decision)) > TITLE_MAX:
        found.append(f"source, screen and title together are over {TITLE_MAX} characters")
    if len(context_of(decision)) > CONTEXT_MAX:
        found.append(f"context is over {CONTEXT_MAX} characters")
    if decision.get("priority") and decision["priority"] not in PRIORITIES:
        found.append(f"priority must be one of {sorted(PRIORITIES)}")
    options = decision.get("options", [])
    if not 1 <= len(options) <= OPTIONS_MAX:
        found.append(f"needs 1 to {OPTIONS_MAX} options")
    links = len(decision.get("links", []))
    for number, option in enumerate(options, 1):
        if not 1 <= len(option.get("label", "")) <= LABEL_MAX:
            found.append(f"option {number} label must be 1 to {LABEL_MAX} characters")
        if len(option.get("description") or "") > DESCRIPTION_MAX:
            found.append(f"option {number} description is over {DESCRIPTION_MAX} characters")
        links += len(option.get("links", []))
    unpictured = [str(number) for number, option in enumerate(options, 1) if not option.get("image")]
    reason = decision.get("no_pictures")
    if unpictured and decision.get("compare"):
        found.append(f"no picture on option {', '.join(unpictured)}: a decision-level picture is a thumbnail and cannot stand in")
    elif unpictured and reason is None:
        found.append(f'no picture on option {", ".join(unpictured)}: add one per option, or "no_pictures" with the reason a picture would show nothing')
    if reason is not None and len(str(reason).strip()) < REASON_MIN:
        found.append(f'"no_pictures" must say why in at least {REASON_MIN} characters; the decider reads it')
    if reason is not None and not unpictured:
        found.append('"no_pictures" is set but every option has a picture: remove it')
    jargon = sorted({match.group(0) for match in JARGON.finditer(card_text(decision))})
    allowed = decision.get("allow_jargon")
    if jargon and allowed is None:
        found.append(f'only the sender can read {", ".join(jargon)}: say it in the decider\'s words and move the reference to a link, or add "allow_jargon" with the reason the decider needs it')
    if allowed is not None and len(str(allowed).strip()) < REASON_MIN:
        found.append(f'"allow_jargon" must say why in at least {REASON_MIN} characters')
    pictures = pictures_of(decision)
    if len(pictures) + links > ATTACHMENTS_MAX:
        found.append(f"{len(pictures)} pictures and {links} links is over {ATTACHMENTS_MAX} attachments")
    for picture in pictures:
        path = images / picture
        if not path.is_file():
            found.append(f"picture not found: {path}")
        elif path.stat().st_size > IMAGE_BYTES_MAX:
            found.append(f"picture over 10 MB: {picture}")
    return found


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("file", type=Path)
    parser.add_argument("--to", required=True, help='an email, or "self"')
    parser.add_argument("--profile", default="mypick")
    parser.add_argument("--images-dir", type=Path)
    parser.add_argument("--only", default="", help="comma-separated keys")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    images = args.images_dir or args.file.parent
    state_file = args.file.with_suffix(".state.json")
    state = json.loads(state_file.read_text()) if state_file.exists() else {}
    only = [key for key in args.only.split(",") if key]
    decisions = [d for d in json.loads(args.file.read_text()) if not only or d["key"] in only]

    keys = [d["key"] for d in decisions]
    repeated = sorted({key for key in keys if keys.count(key) > 1})
    if repeated:
        sys.exit("\n".join(f"{key}: key is used by more than one decision: each needs its own, because they share one state entry" for key in repeated))
    bad = {d["key"]: found for d in decisions if (found := problems(d, images))}
    if bad:
        sys.exit("\n".join(f"{key}: {problem}" for key, found in bad.items() for problem in found))

    for decision in decisions:
        key = decision["key"]
        pictures = pictures_of(decision)
        if len(decision.get("context") or "") > CONTEXT_AIM:
            print(f"{key}: warning: context is over {CONTEXT_AIM} characters, more than a phone screen", file=sys.stderr)
        if args.dry_run:
            print(f"{key}: {title_of(decision)} -> {args.to}, {len(decision['options'])} options, {len(pictures)} pictures")
            continue
        mine = state.setdefault(f"{args.to}:{key}", {"request_id": str(uuid.uuid4()), "uploads": {}})
        save(state_file, state)  # before any network call, so a lost response never costs the request_id

        for picture in pictures:
            if picture in mine["uploads"]:
                continue
            image = base64.b64encode((images / picture).read_bytes()).decode()
            envelope = run(args.profile, "upload-image", {"image": image}, f"{mine['request_id']}:{picture}")
            mine["uploads"][picture] = find(envelope, "upload_id")
            save(state_file, state)

        payload = {
            "recipient": args.to,
            "title": title_of(decision),
            "request_id": mine["request_id"],
            "links": decision.get("links", []),
            "upload_ids": [mine["uploads"][decision["compare"]]] if decision.get("compare") else [],
            "options": [
                {
                    "label": option["label"],
                    **({"description": option["description"]} if option.get("description") else {}),
                    "links": option.get("links", []),
                    "upload_ids": [mine["uploads"][option["image"]]] if option.get("image") else [],
                }
                for option in decision["options"]
            ],
        }
        if context_of(decision):
            payload["context"] = context_of(decision)
        for field in ("due_at", "send_at", "priority"):
            if decision.get(field):
                payload[field] = decision[field]
        # A refused call is stored under its Idempotency-Key and replayed, so each attempt gets a new key.
        # request_id is what stops a second decision being made.
        envelope = run(args.profile, "submit-decision", payload, str(uuid.uuid4()))
        mine["decision_id"] = find(envelope, "id")
        mine["status"] = find(envelope, "status")
        save(state_file, state)
        print(f"{key}: decision {mine['decision_id']} is {mine['status']}")


if __name__ == "__main__":
    main()

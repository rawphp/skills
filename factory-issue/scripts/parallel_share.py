#!/usr/bin/env python3
"""Measure how much of a repo's factory queue can build side by side.

  parallel_share.py OWNER/REPO                    live queue, links and bodies
  parallel_share.py OWNER/REPO --drafts DIR       score DIR/<number>.md bodies as if they were filed
  parallel_share.py OWNER/REPO --label factory:proposed

Read-only. Exit 0 when the share is at or over --target (default 80), 1 when under, 2 on an error.

Each open issue with the label falls in one group:
  free       no open blocker
  in-flight  every open blocker is already in triage, building or has a pull request
  chained    an open blocker is itself waiting in this queue
  held       postponed, or behind something the factory is not building
             (a person's issue, proposed, stuck, needs-info, or another held issue)
Share = (free + in-flight) / (free + in-flight + chained). Held issues are listed, never hidden:
rewriting cannot free them, a person can.
"""
import argparse, json, os, pathlib, re, subprocess, sys

QUERY = """query($owner:String!,$name:String!,$label:String!,$after:String){
 repository(owner:$owner,name:$name){issues(first:50,after:$after,states:OPEN,labels:[$label]){
  pageInfo{hasNextPage endCursor}
  nodes{number title body labels(first:30){nodes{name}}
   blockedBy(first:50){totalCount nodes{number state databaseId repository{nameWithOwner}
     labels(first:30){nodes{name}}}}}}}}"""
MOVING = {"factory:triage", "factory:building", "factory:pr-open"}


def gh(*args):
    env = {k: v for k, v in os.environ.items() if k != "GH_TOKEN"}
    r = subprocess.run(["gh", *args], capture_output=True, text=True, stdin=subprocess.DEVNULL, env=env)
    if r.returncode:
        print(r.stderr.strip(), file=sys.stderr)
        sys.exit(2)
    return json.loads(r.stdout)


def names(node):
    return {l["name"] for l in node["labels"]["nodes"]}


def depends_on(body, repo):
    m = re.search(r"^## Depends on[ \t]*\n(.*?)(?=^## |\Z)", body.replace("\r", ""), re.S | re.M)
    if not m:
        return set()
    return {(r or repo, int(n)) for r, n in re.findall(r"([\w.-]+/[\w.-]+)?#(\d+)", m.group(1))}


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("repo")
    p.add_argument("--label", default="factory:ready")
    p.add_argument("--drafts", type=pathlib.Path)
    p.add_argument("--target", type=float, default=80)
    a = p.parse_args()
    owner, name = a.repo.split("/")
    issues, after = {}, None
    while True:
        extra = ["-f", f"after={after}"] if after else []
        page = gh("api", "graphql", "-f", f"query={QUERY}", "-f", f"owner={owner}", "-f", f"name={name}",
                  "-f", f"label={a.label}", *extra)["data"]["repository"]["issues"]
        issues.update({i["number"]: i for i in page["nodes"]})
        if not page["pageInfo"]["hasNextPage"]:
            break
        after = page["pageInfo"]["endCursor"]

    known, blockers, stale, unlinked = {}, {}, {}, {}
    for n, i in issues.items():
        if i["blockedBy"]["totalCount"] > len(i["blockedBy"]["nodes"]):
            print(f"#{n}: more than 50 blockers, only the first 50 read", file=sys.stderr)
        links = {(b["repository"]["nameWithOwner"], b["number"]): b for b in i["blockedBy"]["nodes"]}
        known.update({k: (b["state"] == "OPEN", names(b)) for k, b in links.items()})
        draft = a.drafts / f"{n}.md" if a.drafts else None
        drafted = bool(draft and draft.exists())
        refs = depends_on(draft.read_text() if drafted else i["body"], a.repo)
        blockers[n] = refs if drafted else refs | set(links)
        stale[n] = {k: b["databaseId"] for k, b in links.items() if k not in refs and b["state"] == "OPEN"}
        unlinked[n] = refs - set(links)
    for n in issues:
        known[(a.repo, n)] = (True, names(issues[n]))
    for repo, num in {k for s in blockers.values() for k in s} - set(known):
        d = gh("api", f"repos/{repo}/issues/{num}")
        known[(repo, num)] = (d["state"] == "open", {l["name"] for l in d["labels"]})

    opened = {n: {k for k in s if known[k][0]} for n, s in blockers.items()}
    held = {n for n in issues if "postponed" in names(issues[n])}
    grew = True
    while grew:
        grew = False
        for n, ks in opened.items():
            if n in held:
                continue
            for k in ks:
                queued = k[0] == a.repo and k[1] in issues
                if (queued and k[1] in held) or (not queued and not known[k][1] & MOVING):
                    held.add(n)
                    grew = True
                    break

    groups = {"free": [], "in-flight": [], "chained": [], "held": []}
    for n in sorted(issues):
        ks = opened[n]
        if n in held:
            g = "held"
        elif not ks:
            g = "free"
        elif any(k[0] == a.repo and k[1] in issues for k in ks):
            g = "chained"
        else:
            g = "in-flight"
        groups[g].append(n)

    def show(k):
        return f"#{k[1]}" if k[0] == a.repo else f"{k[0]}#{k[1]}"

    for g, ns in groups.items():
        print(f"\n{g}: {len(ns)}")
        for n in ns:
            by = ", ".join(show(k) for k in sorted(opened[n]))
            print(f"  #{n} {issues[n]['title'][:90]}" + (f"  <- {by}" if by else ""))
    for title, table in (("links not under ## Depends on (remove, or name them there)", stale),
                         ("open blockers under ## Depends on with no link (add)", unlinked)):
        rows = [(n, k) for n in sorted(table) for k in sorted(table[n]) if known[k][0]]
        if rows:
            print(f"\n{title}:")
            for n, k in rows:
                print(f"  #{n} <- {show(k)}" + (f"  id {table[n][k]}" if table is stale else ""))

    side = len(groups["free"]) + len(groups["in-flight"])
    total = side + len(groups["chained"])
    share = 100 * side / total if total else 100
    print(f"\nparallel share: {side}/{total} = {share:.0f}% (target {a.target:.0f}%), {len(groups['held'])} held")
    sys.exit(0 if share >= a.target else 1)


if __name__ == "__main__":
    main()

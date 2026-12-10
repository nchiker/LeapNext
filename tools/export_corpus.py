#!/usr/bin/env python3
"""P0.4 step 1: export Leap's corpus and manual examples as JSON, for the oracle and the T3 units.

  python3 -I -B tools/export_corpus.py vendor/leap [--excluded FILE] [--counts FILE] > out/baseline/cases.json

Reads (never writes) <leap>/tools/qual/corpus.py and <leap>/docs/manual/*.md through manual_examples.
Output: a JSON list of case records, corpus first, then manual (kind "run" only):
  corpus  {set, id, lines, keys, maxi, packages, post_lost, tags}   (cases with `enhanced` in `only`)
  manual  {set, id, lines, keys, maxi, packages, brk, rows, shot, tags, err, code, source}
          err = ["ce"|"ve", n] (the example's `err=`), code/source = its `code=N` / `source=N` size expectations (manual_run.py:248-253)
`tags`: "timing" by line content, "rnd" (RND with no earlier RANDOMISE n, n a non-zero literal).
-I and -B keep this process from reading the environment's sys.path or writing __pycache__ into <leap>.
"""
import argparse
import json
import os
import re
import sys

ap = argparse.ArgumentParser()
ap.add_argument("leap")
ap.add_argument("--excluded")
ap.add_argument("--counts")
args = ap.parse_args()
sys.path.insert(0, os.path.join(os.path.abspath(args.leap), "tools", "qual"))
sys.dont_write_bytecode = True
import corpus                      # noqa: E402
import manual_examples as M        # noqa: E402

TIMING = re.compile(r"\b(PAUSE|INKEY\$?|STICK|PEEK|USR)\b", re.I)
RND = re.compile(r"\bRND\b", re.I)
RANDOMISE = re.compile(r"\bRANDOMISE\s+(\d+)", re.I)


def tags(lines):
    out = []
    if any(TIMING.search(l) for l in lines):
        out.append("timing")
    text = "\n".join(lines)
    for m in RND.finditer(text):
        if not any(int(r.group(1)) != 0 for r in RANDOMISE.finditer(text[:m.start()])):
            out.append("rnd")
            break
    return out


for c in corpus.CASES:
    for l in c.lines:
        l.encode("latin-1")         # the harness stores lines as latin-1: fail here, not in the oracle

cases, excluded = [], []
for c in corpus.CASES:
    if "enhanced" not in c.only:
        excluded.append({"set": "corpus", "id": c.cid, "reason": "not in `enhanced` (only %s)" % ",".join(c.only)})
        continue
    if c.prepare:
        raise SystemExit("case %s has a prepare hook: P0.4 has no support for it" % c.cid)
    cases.append({"set": "corpus", "id": c.cid, "lines": c.lines, "keys": [int(k) for k in c.keys], "maxi": c.maxi,
                  "packages": list(c.packages), "post_lost": bool(c.post), "tags": tags(c.lines)})
REASON = {"keys": "editor typing through the keyboard: a T2 unit in P3.2", "session": "editor typing through the keyboard: a T2 unit in P3.2",
          "tape": "tape is dropped (OD13)"}
for c in M.CASES:
    if c.kind != "run":
        excluded.append({"set": "manual", "id": c.cid, "reason": "%s: %s" % (c.kind, REASON[c.kind])})
        continue
    cases.append({"set": "manual", "id": c.cid, "lines": c.lines, "keys": [int(k) for k in c.keys], "maxi": c.maxi,
                  "packages": list(c.pkgs), "brk": c.brk, "rows": c.rows, "shot": c.shot, "tags": tags(c.lines),
                  "err": list(c.err) if c.err else None, "code": c.code, "source": c.source})

counts = {
    "corpus": {"total": len(corpus.CASES), "applicable": sum("enhanced" in c.only for c in corpus.CASES),
               "exported": sum(1 for c in cases if c["set"] == "corpus"), "post_lost": sum(1 for c in cases if c.get("post_lost"))},
    "manual": {"total": len(M.CASES), "exported": sum(1 for c in cases if c["set"] == "manual"),
               "excluded": sum(1 for c in M.CASES if c.kind != "run")},
    "tags": {t: sorted("%s:%s" % (c["set"], c["id"]) for c in cases if t in c["tags"]) for t in ("timing", "rnd")},
}
if args.excluded:
    json.dump(excluded, open(args.excluded, "w"), indent=1)
if args.counts:
    json.dump(counts, open(args.counts, "w"), indent=1)
json.dump(cases, sys.stdout, indent=None, separators=(",", ":"))
sys.stdout.write("\n")

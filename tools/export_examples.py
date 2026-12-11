#!/usr/bin/env python3
"""P3.2: export Leap's `keys` and `session` manual examples (the 27 that tools/export_corpus.py excludes) as JSON, for tools/oracle-examples.mjs.

  python3 -I -B tools/export_examples.py vendor/leap > examples-input.json

Reads (never writes) <leap>/tools/qual/manual_examples.py and <leap>/docs/manual/*.md. Output: a JSON list, in manual order:
  keys     {id, where, kind: "keys", keycodes, out}                      out = the `screen` block's text (None = not checked); `...` stands for blank rows
  session  {id, where, kind: "session", lines, steps: [[cmd, want]], keys, maxi}   want = the exact text, or ["ce"|"ve", n]
-I and -B keep this process from reading the environment's sys.path or writing __pycache__ into <leap>.
"""
import json
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.abspath(sys.argv[1]), "tools", "qual"))
import manual_examples as M        # noqa: E402

out = []
for c in M.CASES:
    if c.kind == "keys":
        out.append({"id": c.cid, "where": c.where(), "kind": "keys", "keycodes": [int(k) for k in c.keycodes], "out": c.out, "maxi": c.maxi})
    elif c.kind == "session":
        out.append({"id": c.cid, "where": c.where(), "kind": "session", "lines": c.lines, "steps": [[cmd, list(w) if isinstance(w, tuple) else w] for cmd, w in c.steps],
                    "keys": [int(k) for k in c.keys], "maxi": c.maxi, "brk": c.brk, "out": c.out})
json.dump(out, sys.stdout, separators=(",", ":"))
sys.stdout.write("\n")

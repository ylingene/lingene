#!/usr/bin/env python3
"""Renumber a gallery YAML and its image files.

Removes commented-out image entries (and deletes their files), renumbers the
gallery's numbered images 1..N in YAML order, renames the files to match,
updates references elsewhere in content/ and src/, and validates the result.

Dry run by default; pass --apply to make changes.

Exit codes: 0 ok, 1 error, 2 mismatches found (nothing changed).
"""
import argparse
import hashlib
import os
import re
import subprocess
import sys
from collections import Counter

ACTIVE_RE = re.compile(r"^-\s+image:\s*(\S+)")
COMMENTED_RE = re.compile(r"^\s*#\s*-\s+image:\s*(\S+)")
# Only known entry keys, so a section header like "# Tokyo: day 2" isn't swallowed.
COMMENTED_CONT_RE = re.compile(r"^\s*#\s+(alt|type):")
ALT_RE = re.compile(r"^\s+alt:\s*(.*)$")
NUMBERED_RE = re.compile(
    r"^(?P<prefix>.+?)-(?P<num>\d+)(?P<suffix>-[^./]*)?\.(?P<ext>[A-Za-z0-9]+)$"
)
REF_EXTS = {".md", ".mdx", ".yaml", ".yml", ".js", ".jsx", ".ts", ".tsx", ".json", ".css", ".scss"}


class Entry:
    def __init__(self, kind, start, path):
        self.kind = kind  # "active" | "commented"
        self.start = start  # index of the image line
        self.end = start + 1  # exclusive
        self.path = path  # path as written in the YAML
        self.alt = None

    @property
    def filename(self):
        return os.path.basename(self.path)


def parse(lines):
    entries = []
    i = 0
    while i < len(lines):
        line = lines[i]
        m = ACTIVE_RE.match(line)
        if m:
            e = Entry("active", i, m.group(1))
            j = i + 1
            while j < len(lines) and lines[j].strip() and lines[j][0] in " \t" and not lines[j].lstrip().startswith("#"):
                a = ALT_RE.match(lines[j])
                if a:
                    e.alt = a.group(1).rstrip("\n")
                j += 1
            e.end = j
            entries.append(e)
            i = j
            continue
        m = COMMENTED_RE.match(line)
        if m:
            e = Entry("commented", i, m.group(1))
            j = i + 1
            while j < len(lines) and COMMENTED_CONT_RE.match(lines[j]):
                j += 1
            e.end = j
            entries.append(e)
            i = j
            continue
        i += 1
    return entries


def fmt(prefix, n, width, suffix, ext):
    num = f"{n:0{width}d}" if width else str(n)
    return f"{prefix}-{num}{suffix or ''}.{ext}"


def sha(path):
    with open(path, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


def repo_root(start):
    try:
        return subprocess.check_output(
            ["git", "rev-parse", "--show-toplevel"], cwd=start, text=True
        ).strip()
    except Exception:
        return None


def find_refs(root, folder_name, names, skip):
    """Return {path: [(name, count)]} for references to folder_name/name."""
    if not names:
        return {}, None
    alt = "|".join(re.escape(f"{folder_name}/{n}") for n in sorted(names, key=len, reverse=True))
    rx = re.compile(rf"(?<=/)(?:{alt})(?![\w.-])")
    hits = {}
    for top in ("content", "src"):
        base = os.path.join(root, top)
        for dirpath, dirnames, filenames in os.walk(base):
            dirnames[:] = [d for d in dirnames if d not in ("node_modules", ".cache", "public")]
            for fn in filenames:
                if os.path.splitext(fn)[1].lower() not in REF_EXTS:
                    continue
                p = os.path.join(dirpath, fn)
                if os.path.abspath(p) == os.path.abspath(skip):
                    continue
                try:
                    text = open(p, encoding="utf-8").read()
                except (UnicodeDecodeError, OSError):
                    continue
                found = rx.findall(text)
                if found:
                    hits[p] = Counter(f.split("/", 1)[1] for f in found)
    return hits, rx


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("yaml", help="path to the gallery YAML")
    ap.add_argument("--apply", action="store_true", help="make the changes (default: dry run)")
    args = ap.parse_args()

    yaml_path = os.path.abspath(args.yaml)
    if not os.path.isfile(yaml_path):
        print(f"ERROR: {args.yaml} not found")
        return 1
    yaml_dir = os.path.dirname(yaml_path)
    root = repo_root(yaml_dir) or os.path.dirname(os.path.dirname(yaml_dir))

    lines = open(yaml_path, encoding="utf-8").read().splitlines(keepends=True)
    entries = parse(lines)
    if not entries:
        print("ERROR: no image entries found")
        return 1

    # Dominant image folder, then dominant numbered prefix within it.
    def folder_of(e):
        return os.path.normpath(os.path.join(yaml_dir, os.path.dirname(e.path)))

    folder = Counter(folder_of(e) for e in entries).most_common(1)[0][0]
    in_folder = [e for e in entries if folder_of(e) == folder]
    prefixes = Counter(m.group("prefix") for e in in_folder if (m := NUMBERED_RE.match(e.filename)))
    if not prefixes:
        print(f"ERROR: no numbered images (<prefix>-<n>.<ext>) found in {folder}")
        return 1
    prefix = prefixes.most_common(1)[0][0]

    def numbered(name):
        m = NUMBERED_RE.match(name)
        return m if m and m.group("prefix") == prefix else None

    active = [e for e in in_folder if e.kind == "active" and numbered(e.filename)]
    commented = [e for e in in_folder if e.kind == "commented" and numbered(e.filename)]
    commented_all = [e for e in entries if e.kind == "commented"]
    disk = sorted(f for f in os.listdir(folder) if numbered(f) and not f.startswith("."))
    ignored_disk = sorted(f for f in os.listdir(folder) if not numbered(f) and not f.startswith("."))

    nums = [numbered(n).group("num") for n in [e.filename for e in active + commented] + disk]
    padded = [n for n in nums if len(n) > 1 and n.startswith("0")]
    width = max(len(n) for n in padded) if padded else 0

    rel_folder = os.path.relpath(folder, root)
    print(f"Gallery:  {os.path.relpath(yaml_path, root)}")
    print(f"Folder:   {rel_folder}")
    print(f"Pattern:  {prefix}-{'N' * width if width else 'N'}[-suffix].ext"
          f" ({'zero-padded to ' + str(width) if width else 'no padding'})")
    if ignored_disk:
        print(f"Ignored (not in numbered set): {', '.join(ignored_disk)}")
    print()

    # ---- Pre-flight ----
    problems = []
    active_names = [e.filename for e in active]
    dupes = [n for n, c in Counter(active_names).items() if c > 1]
    if dupes:
        problems.append(f"Duplicate active entries: {', '.join(dupes)}")
    disk_set = set(disk)
    missing = [n for n in active_names if n not in disk_set]
    if missing:
        problems.append("Active YAML entries whose file is missing:\n    " + "\n    ".join(missing))
    listed = set(active_names) | {e.filename for e in commented}
    orphans = [f for f in disk if f not in listed]
    if orphans:
        problems.append("Numbered files on disk not in the YAML (active or commented):\n    " + "\n    ".join(orphans))
    n_total = len(active)
    if width and len(str(n_total)) > width:
        problems.append(f"{n_total} images do not fit the {width}-digit padding")
    if problems:
        print("MISMATCHES — nothing changed:")
        for p in problems:
            print(f"  - {p}")
        return 2

    # ---- Plan ----
    active_set = set(active_names)
    to_delete = sorted({e.filename for e in commented if e.filename not in active_set and e.filename in disk_set})
    already_gone = sorted({e.filename for e in commented if e.filename not in disk_set})
    renames = {}
    for k, e in enumerate(active, 1):
        m = numbered(e.filename)
        new = fmt(prefix, k, width, m.group("suffix"), m.group("ext"))
        if new != e.filename:
            renames[e.filename] = new

    folder_name = os.path.basename(folder)
    ref_hits, ref_rx = find_refs(root, folder_name, set(renames) | set(to_delete) | set(already_gone), yaml_path)
    deleted_names = set(to_delete) | set(already_gone)

    print(f"Commented-out entries to remove: {len(commented_all)}")
    for e in commented_all:
        print(f"    {e.filename}" + (f"  ({e.alt})" if e.alt else ""))
    print(f"Files to delete: {len(to_delete)}" + (f"  (already gone: {', '.join(already_gone)})" if already_gone else ""))
    for f in to_delete:
        print(f"    {f}")
    print(f"Files to rename: {len(renames)} of {n_total}")
    for old, new in list(renames.items())[:5]:
        print(f"    {old} -> {new}")
    if len(renames) > 5:
        print(f"    ... and {len(renames) - 5} more")
    stale = []
    if ref_hits:
        print("References outside the gallery YAML:")
        for p, c in ref_hits.items():
            for name, cnt in c.items():
                if name in deleted_names:
                    stale.append((p, name))
                    print(f"    {os.path.relpath(p, root)}: {name} (DELETED — will not be edited)")
                else:
                    print(f"    {os.path.relpath(p, root)}: {name} -> {renames[name]}")
    else:
        print("References outside the gallery YAML: none")
    print()

    if not args.apply:
        print("Dry run — re-run with --apply to make these changes.")
        return 0

    # ---- Apply ----
    before = [(sha(os.path.join(folder, e.filename)), e.alt) for e in active]

    for f in to_delete:
        os.remove(os.path.join(folder, f))
    tmp = {old: f".renumber-tmp-{old}" for old in renames}
    for old, t in tmp.items():
        os.rename(os.path.join(folder, old), os.path.join(folder, t))
    for old, t in tmp.items():
        os.rename(os.path.join(folder, t), os.path.join(folder, renames[old]))

    drop = set()
    for e in commented_all:
        drop.update(range(e.start, e.end))
    by_line = {e.start: e for e in active}
    out = []
    for i, line in enumerate(lines):
        if i in drop:
            continue
        e = by_line.get(i)
        if e and e.filename in renames:
            new_path = e.path[: -len(e.filename)] + renames[e.filename]
            line = line.replace(e.path, new_path, 1)
        out.append(line)
    with open(yaml_path, "w", encoding="utf-8") as f:
        f.writelines(out)

    for p in ref_hits:
        text = open(p, encoding="utf-8").read()

        def sub(m):
            name = m.group(0).split("/", 1)[1]
            return f"{folder_name}/{renames[name]}" if name in renames else m.group(0)

        new_text = ref_rx.sub(sub, text)
        if new_text != text:
            with open(p, "w", encoding="utf-8") as f:
                f.write(new_text)

    # ---- Validate ----
    print("Applied. Validating...")
    ok = True
    lines2 = open(yaml_path, encoding="utf-8").read().splitlines(keepends=True)
    entries2 = parse(lines2)
    active2 = [e for e in entries2 if e.kind == "active" and folder_of(e) == folder and numbered(e.filename)]
    got = [int(numbered(e.filename).group("num")) for e in active2]
    expected = list(range(1, len(active2) + 1))
    if got != expected:
        ok = False
        gaps = sorted(set(expected) - set(got))
        print(f"  FAIL sequence: not 1..{len(active2)} (missing: {gaps[:10]})")
    else:
        print(f"  ok   sequence 1..{len(active2)}, no gaps")
    if width and any(len(numbered(e.filename).group("num")) != width for e in active2):
        ok = False
        print(f"  FAIL padding: some numbers are not {width} digits")
    if any(e.kind == "commented" for e in entries2):
        ok = False
        print("  FAIL commented-out entries remain")
    disk2 = sorted(f for f in os.listdir(folder) if numbered(f) and not f.startswith("."))
    if len(disk2) != len(active2) or set(disk2) != {e.filename for e in active2}:
        ok = False
        print(f"  FAIL counts: {len(disk2)} numbered files vs {len(active2)} YAML entries")
    else:
        print(f"  ok   {len(disk2)} numbered files == {len(active2)} YAML entries")
    after = [(sha(os.path.join(folder, e.filename)), e.alt) for e in active2]
    if after != before:
        ok = False
        bad = sum(a != b for a, b in zip(before, after)) + abs(len(before) - len(after))
        print(f"  FAIL alt text: {bad} images no longer match their original alt text")
    else:
        print("  ok   every image kept its original alt text")
    remaining, _ = find_refs(root, folder_name, set(renames) - set(renames.values()), yaml_path)
    if remaining:
        ok = False
        print("  FAIL stale references remain: " + ", ".join(os.path.relpath(p, root) for p in remaining))
    elif ref_hits:
        print(f"  ok   updated references in {len(ref_hits)} file(s)")
    for p, name in stale:
        print(f"  WARN {os.path.relpath(p, root)} still references deleted {name}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())

---
name: renumber-gallery
description: Clean up a photo gallery YAML in content/galleries/ — remove commented-out image entries (and delete those image files), renumber the remaining images so they're sequential in YAML order, rename the image files to match, update references elsewhere, and validate. Use when the user asks to renumber, re-sequence, clean up, or remove commented images from a gallery YAML (e.g. japan-2026.yaml), or to make gallery image filenames sequential.
---

# Renumber a gallery

## Which gallery

Use the YAML path from the user's message. If they didn't give one, use the gallery YAML that is
selected or open in the IDE (`content/galleries/*.yaml`). If there's still none, or it's ambiguous,
ask which gallery. The user's message may also include extra instructions (e.g. "also comment out
X first") — do those before running the script.

## Repo context

-   Galleries: `content/galleries/<name>.yaml`. Each entry is
    ```yaml
    - image: ../images/photography/<folder>/<prefix>-<n>[-suffix].jpg
      alt: Alt text
    ```
    (some galleries add `type:`). Comment lines like `# Nagasaki` are **section headers** — keep them.
    A commented-out entry looks like `# - image: …` followed by `#   alt: …`.
-   Images: `content/images/photography/<folder>/`. Files outside the gallery's numbered pattern
    (e.g. `shimanami-kaido-sakura.jpg`, used as a collection hero) are not part of the numbered set:
    never rename or delete them.
-   Naming style varies per gallery and must be preserved: `japan-001.jpg` (3-digit padding),
    `japan-1.jpg` (no padding), `taiwan-001-taipei-101-sunset.jpg` (descriptive suffix travels with
    the image when it's renumbered).
-   Images are referenced outside their gallery: `content/collections/*/index.md` (`hero:`),
    `content/galleries/photography.yaml` (reuses images from other galleries), and `src/` (e.g.
    `src/pages/404.js`). The script updates these.
-   File names must stay unique — the image id is used as a React key.

## Steps

1. Check `git status --short -- <yaml> <image folder>`. Uncommitted edits (the user commenting out
   entries, deleting files, reordering) are expected — mention them, don't revert them.
2. Dry run (from the repo root):
    ```sh
    python3 .claude/skills/renumber-gallery/scripts/renumber_gallery.py content/galleries/<name>.yaml
    ```
    It shows the detected pattern, commented entries to remove, files to delete, renames, and
    references to update.
3. If it exits with **MISMATCHES** (exit code 2) — an active entry whose file is missing, a numbered
   file not in the YAML at all, duplicate entries, or the count overflowing the padding — **stop and
   ask the user** how to proceed. Nothing has been changed.
   Also ask before applying if the dry run looks surprising (wrong prefix detected, a reference to a
   file that will be deleted).
4. Otherwise apply:

    ```sh
    python3 .claude/skills/renumber-gallery/scripts/renumber_gallery.py content/galleries/<name>.yaml --apply
    ```

    It deletes commented entries and their files, renames via temp names (no overwrites), rewrites
    the YAML, updates references, then validates:

    - numbering is 1..N with no gaps (and correct padding),
    - numbered file count == numbered YAML entries (non-numbered files ignored),
    - every image kept its original alt text (file hash + alt pairs compared before/after),
    - no stale references remain.

    Any `FAIL` line means stop and investigate before reporting success.

5. Report to the user: entries removed, files deleted, how many renamed (with an example or two),
   references updated, and the validation results. Don't commit. Note that git shows most renames as
   modified files, since files take over each other's numbers.

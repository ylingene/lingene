#!/bin/sh
# Adds a pre-commit hook next to the Git LFS hooks. Runs after `yarn install`.
#
# Don't replace this with Husky or core.hooksPath: both make git ignore
# .git/hooks, and the Git LFS hook in there uploads photos on push.

hooks=$(git rev-parse --git-path hooks 2>/dev/null) || exit 0
hook="$hooks/pre-commit"
marker="Installed by scripts/install-git-hooks.sh"

if [ -e "$hook" ] && ! grep -q "$marker" "$hook"; then
    echo "Kept your existing pre-commit hook, so commits won't be linted or formatted: $hook" >&2
    exit 0
fi

# Worktrees share this hook, so it does nothing on branches without .githooks
mkdir -p "$hooks"
cat >"$hook" <<HOOK
#!/bin/sh
# $marker
[ -x .githooks/pre-commit ] || exit 0
exec .githooks/pre-commit
HOOK
chmod +x "$hook"

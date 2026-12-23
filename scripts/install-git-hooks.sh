#!/bin/sh
# Adds the hooks in .githooks next to the Git LFS hooks. Runs after `yarn install`.
#
# Don't replace this with Husky or core.hooksPath: both make git ignore
# .git/hooks, and the Git LFS hook in there uploads photos on push.

hooks=$(git rev-parse --git-path hooks 2>/dev/null) || exit 0

# Git LFS already has the pre-push hook file, and can overwrite changes to it. So
# this adds the photo check through Git's settings instead, which Git runs as well
# as that file. Like the hook below, it does nothing on branches without .githooks.
git config hook.photo-check.command "[ ! -f .githooks/pre-push ] || sh .githooks/pre-push"
git config hook.photo-check.event pre-push
if ! git hook list pre-push 2>/dev/null | grep -q photo-check; then
    echo "Pushes won't check CI's photo cache, because that needs Git 2.54 or later" >&2
fi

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

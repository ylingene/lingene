#!/bin/sh
# Adds the hooks in .githooks next to the Git LFS hooks. Runs after `yarn install`.
#
# Don't replace this with Husky or core.hooksPath: both make git ignore
# .git/hooks, and the Git LFS hook in there uploads photos on push.

hooks=$(git rev-parse --git-path hooks 2>/dev/null) || exit 0
marker="Installed by scripts/install-git-hooks.sh"
mkdir -p "$hooks"

# Worktrees share these hooks, so they do nothing on branches without .githooks

install_pre_commit() {
    hook="$hooks/pre-commit"
    if [ -e "$hook" ] && ! grep -q "$marker" "$hook"; then
        echo "Kept your existing pre-commit hook, so commits won't be linted or formatted: $hook" >&2
        return
    fi

    cat >"$hook" <<HOOK
#!/bin/sh
# $marker
[ -x .githooks/pre-commit ] || exit 0
exec .githooks/pre-commit
HOOK
    chmod +x "$hook"
}

# Git allows one pre-push hook, and Git LFS needs it to upload photos. So this
# adds a line to that hook instead of replacing it.
install_pre_push() {
    hook="$hooks/pre-push"
    if [ ! -e "$hook" ]; then
        git lfs update >/dev/null 2>&1
    fi
    if grep -q "$marker" "$hook" 2>/dev/null; then
        return
    fi
    if ! grep -q "git lfs pre-push" "$hook" 2>/dev/null; then
        echo "Didn't add the check for CI's saved photos, because there's no Git LFS hook at $hook" >&2
        return
    fi

    # Git LFS reads the list of what's being pushed from stdin, so keep the
    # check away from it
    new="$hook.new"
    {
        sed -n 1p "$hook"
        echo "# $marker"
        echo "[ ! -x .githooks/pre-push ] || .githooks/pre-push </dev/null"
        sed 1d "$hook"
    } >"$new" && chmod +x "$new" && mv "$new" "$hook"
}

install_pre_commit
install_pre_push

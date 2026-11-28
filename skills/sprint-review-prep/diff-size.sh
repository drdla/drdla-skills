#!/usr/bin/env bash
# Prints how much each merged commit changed against its first parent: hash, files, changed lines.
# Lock files and snapshots are left out, because they inflate a diff without anyone writing them.
# Usage: diff-size.sh <merge-or-squash-commit>...
set -euo pipefail
for commit in "$@"; do
  git diff --numstat "$commit^1" "$commit" -- . \
    ':(exclude,glob)**/*-lock.*' ':(exclude,glob)**/*.lock' ':(exclude,glob)**/*.snap' |
    awk -v commit="$commit" '{ files++; if ($1 != "-") lines += $1 + $2 } END { print substr(commit, 1, 10), files + 0, lines + 0 }'
done

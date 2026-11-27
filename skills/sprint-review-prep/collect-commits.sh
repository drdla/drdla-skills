#!/usr/bin/env bash
# Prints the current git user's commits on all branches since the last sprint review ended,
# merge commits excluded and each subject once: short hash, date, subject.
# Usage: collect-commits.sh [since]   since is a git date such as "last friday 15:00" (the default).
set -euo pipefail
git log --all --no-merges --author="$(git config user.name)" --since="${1:-last friday 15:00}" \
  --pretty='%h %ad %s' --date=short | awk '{ subject = substr($0, index($0, $3)) } !seen[subject]++'

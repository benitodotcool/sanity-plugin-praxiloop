#!/usr/bin/env bash
# Checks the commits of a range, and the title and branch of a pull request if given: check-commits.sh <from>..<to> [title] [branch]
# The history before the range is never looked at. Merge commits keep the subject GitHub gives them.
set -euo pipefail

subject='^(feat|fix|refactor|perf|style|docs|test|build|ci|chore|revert)(\([a-z0-9._/-]+\))?!?: [^A-Z .](.*[^. ])?$'
branch='^(feat|fix|refactor|perf|style|docs|test|build|ci|chore|revert)/[a-z0-9]+(-[a-z0-9]+)*$'
signature='^(co-authored-by:.*(claude|anthropic)|claude-session:|.*generated with.*claude)'
failed=0

fail() {
  echo "$1 $2"
  echo "  $3"
  failed=1
}

check_subject() {
  if ! LC_ALL=C grep -Eq "$subject" <<<"$2"; then
    fail "$1" "$2" 'Expected "type(scope): what changed", lowercase, no final period. The scope is optional.'
  elif ((${#2} > 100)); then
    fail "$1" "$2" "The subject has ${#2} characters. The limit is 100, aim for 60."
  fi
}

[ -z "${2:-}" ] || check_subject 'Pull request:' "$2"

if [ -n "${3:-}" ] && { ! LC_ALL=C grep -Eq "$branch" <<<"$3" || [[ $3 == *claude* ]]; }; then
  fail 'Branch:' "$3" 'Expected "type/short-summary", lowercase with hyphens, without "claude".'
fi

commits=$(git rev-list --reverse "$1")
for commit in $commits; do
  id=${commit:0:7}
  title=$(git log -1 --format=%s "$commit")
  git rev-parse -q --verify "$commit^2" >/dev/null || check_subject "$id" "$title"
  if git log -1 --format=%B "$commit" | grep -Eiq "$signature"; then
    fail "$id" "$title" 'Remove the Claude signature from the message.'
  fi
done

[ "$failed" = 0 ] && echo "$(wc -w <<<"$commits" | tr -d ' ') commits checked"
exit "$failed"

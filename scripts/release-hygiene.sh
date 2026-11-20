#!/usr/bin/env bash
# Release hygiene (implementation plan §3.5, P1.4.4): shipped web code must not contain unfinished work.
# Scans src/ (tests, stories and legacy/ are exempt). ESLint separately blocks console, alert, confirm and raw fetch.
# A line can be exempted only with a trailing `hygiene-allow: <reason>` comment, reviewed in the PR.
set -uo pipefail

cd "$(dirname "$0")/.."
status=0

check() { # check <description> <extended-regex> [grep options…]
  local description="$1" pattern="$2"
  shift 2
  local hits
  hits="$(grep -rnIE "$@" --include='*.ts' --include='*.tsx' --include='*.css' --include='*.json' \
    --exclude='*.test.ts' --exclude='*.test.tsx' --exclude='*.stories.tsx' --exclude='schema.d.ts' \
    "$pattern" src | grep -v 'hygiene-allow:' || true)"
  if [[ -n "$hits" ]]; then
    echo "✗ $description"
    echo "$hits" | sed 's/^/    /'
    status=1
  else
    echo "✓ $description"
  fi
}

check "No placeholder copy" '(coming soon|lorem ipsum|under construction|\bTBD\b|\bTODO\b|\bFIXME\b|work in progress)' -i
check "No mock or fixture data in shipped code" "(from ['\"][^'\"]*(mock|fixture|faker|msw)[^'\"]*['\"]|\bmock(Data|Users|Payments)\b)" -i
check "No disabled menu entries for unbuilt features" '(disabled[^>]*(soon|later|upcoming))' -i
dev_routes="$(find src/app -type d \( -name '_dev' -o -name 'dev' -o -name 'playground' -o -name 'sandbox' -o -name 'test' \) 2>/dev/null)"
if [[ -n "$dev_routes" ]]; then
  echo "✗ No dev-only route folders"
  echo "$dev_routes" | sed 's/^/    /'
  status=1
else
  echo "✓ No dev-only route folders"
fi

if [[ $status -ne 0 ]]; then
  echo
  echo "Release hygiene failed. Finish or remove the work above, or keep it behind a server-side feature flag (plan §3.5)."
fi
exit $status

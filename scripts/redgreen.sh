#!/usr/bin/env bash
# scripts/redgreen.sh: a green counts only if its red was provoked on purpose in the same run.
#
# Each plant below breaks one thing in a throwaway copy of the repository, runs the check that should notice, and
# passes only if that check FAILS. Then the untouched tree must pass. Exit 0 = every red was caught and the tree is
# green. Nothing in the working tree is changed.
#
#   plant                                   the check that must go red
#   1 a type error                          tsc
#   2 the admin session guard removed       integration: "answers 401 on every admin API route"
#   3 the noindex header removed            integration: "marks every response noindex"
#   4 the version taken out of the UPDATE   integration: "answers 409 to the second of two writers"
#   5 an agent allowed to undo a sale       unit: "keeps a direct sale and the undoing of a sale for a manager"
#   6 an em dash in the copy                unit: "carries no em dash, en dash or guillemet"
#   7 secondary text made paler             unit: "ink-2 on paper is at least 4.5"
#   8 the audit log's delete trigger gone   integration: "keeps the audit log append-only"
#   9 the version out of the price UPDATE   integration: "refuses a price sent with a version that is no longer current"
set -u
cd "$(dirname "$0")/.."
ROOT=$(pwd)
WORK=$(mktemp -d "${TMPDIR:-/tmp}/planmap-redgreen.XXXXXX")
trap 'rm -rf "$WORK"' EXIT
caught=0; missed=0

fresh() {
  rm -rf "$WORK/tree"; mkdir -p "$WORK/tree"
  tar -C "$ROOT" --exclude=./node_modules --exclude=./.wrangler --exclude=./.tmp --exclude=./.git --exclude=./test-results --exclude=./playwright-report -cf - . | tar -C "$WORK/tree" -xf -
  ln -s "$ROOT/node_modules" "$WORK/tree/node_modules"
}

# plant NAME FILE PYTHON-EXPRESSION-ON-t COMMAND...   (the expression must change the file, or the plant is void)
plant() {
  local name=$1 file=$2 edit=$3; shift 3
  fresh
  if ! python3 - "$WORK/tree/$file" "$edit" <<'PY'
import sys
path, edit = sys.argv[1], sys.argv[2]
t = open(path, encoding='utf-8').read()
new = eval(edit, {'t': t})
if new == t:
    sys.exit(3)
open(path, 'w', encoding='utf-8').write(new)
PY
  then echo "VOID   $name: the plant changed nothing in $file"; missed=$((missed+1)); return; fi
  ( cd "$WORK/tree" && "$@" ) > "$WORK/out.log" 2>&1
  local status=$?
  if [ $status -ne 0 ]; then echo "RED    $name (exit $status, as it must)"; caught=$((caught+1))
  else echo "MISSED $name: the check stayed green with the fault planted"; missed=$((missed+1)); fi
}

plant "1 type error" src/shared/transitions.ts "t.replace('export const NOTE_MAX = 140;', 'export const NOTE_MAX: string = 140;')" \
  npx tsc --noEmit -p tsconfig.json
plant "2 admin session guard removed" src/worker/index.ts "t.replace(\"if (!user) return fail(401, 'unauthorized');\", \"if (!user) user = { id: 1, username: 'x', name: 'x', role: 'manager' };\").replace('const user = await sessionUser(env.DB, request, now);\n    if (!user) user', 'let user = await sessionUser(env.DB, request, now);\n    if (!user) user')" \
  npx vitest run tests/integration -t "answers 401 on every admin API route"
plant "3 noindex header removed" src/worker/index.ts "t.replace(\"if (env.SITE_INDEXABLE !== 'true') out.headers.set('X-Robots-Tag', 'noindex, nofollow');\", '')" \
  npx vitest run tests/integration -t "marks every response noindex"
plant "4 version out of the UPDATE" src/worker/db.ts "t.replace('WHERE id = ?6 AND version = ?7 AND status = ?8', 'WHERE id = ?6 AND ?7 = ?7 AND status = ?8')" \
  npx vitest run tests/integration -t "answers 409 to the second of two writers"
plant "5 agent may undo a sale" src/shared/transitions.ts "t.replace(\"sold: { available: ['manager'] }\", \"sold: { available: ['agent', 'manager'] }\")" \
  npx vitest run tests/unit -t "keeps a direct sale"
plant "6 em dash in the copy" src/shared/i18n.ts "t.replace(\"howTitle: 'How reserving works'\", \"howTitle: 'How reserving works — step by step'\")" \
  npx vitest run tests/unit -t "carries no em dash"
plant "7 secondary text paler" src/shared/tokens.ts "t.replace(\"'ink-2': '#45526B'\", \"'ink-2': '#8C95A6'\")" \
  npx vitest run tests/unit -t "ink-2 on paper"
plant "8 audit delete trigger gone" migrations/0001_schema.sql "t.replace(\"CREATE TRIGGER audit_log_no_delete BEFORE DELETE ON audit_log\nBEGIN\n  SELECT RAISE(ABORT, 'audit_log is append-only');\nEND;\", '')" \
  npx vitest run tests/integration -t "keeps the audit log append-only"

plant "9 version out of the price UPDATE" src/worker/db.ts "t.replace('WHERE id = ?5 AND version = ?6', 'WHERE id = ?5 AND ?6 = ?6')" \
  npx vitest run tests/integration -t "refuses a price sent with a version"

echo "--- the untouched tree"
npx tsc --noEmit -p tsconfig.json && npx tsc --noEmit -p tsconfig.client.json && npx vitest run > "$WORK/green.log" 2>&1
green=$?
tail -4 "$WORK/green.log"
echo "reds caught: $caught of 9 · missed or void: $missed · green tree exit: $green"
[ $missed -eq 0 ] && [ $caught -eq 9 ] && [ $green -eq 0 ]

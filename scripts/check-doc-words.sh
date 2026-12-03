#!/usr/bin/env bash
# Checks documentation word counts against the limits in CLAUDE.md §B.
cd "$(dirname "$0")/.." || exit 1
status=0
while read -r file limit; do
  if [ ! -f "$file" ]; then
    echo "MISSING  $file"
    status=1
    continue
  fi
  words=$(wc -w < "$file")
  if [ "$words" -gt "$limit" ]; then
    echo "OVER     $file $words/$limit"
    status=1
  else
    echo "ok       $file $words/$limit"
  fi
done <<'EOF'
CLAUDE.md 800
MEMORY.md 400
architecture.md 1200
progress.md 500
docs/PRD.md 1500
docs/TRD.md 1500
docs/UI-UX.md 1200
docs/DB-SCHEMA.md 1000
docs/SECURITY.md 1000
docs/DESIGN.md 1200
docs/README.md 300
docs/DOCUMENTATION-CHECKLIST.md 300
EOF
exit $status

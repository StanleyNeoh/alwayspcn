#!/usr/bin/env bash
# Run from this folder. Keep raw metadata in a private scratch directory.
set -eu
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
url=https://api-production.data.gov.sg/v2/public/api/datasets
fetch() {
  curl --rate 3/s --max-time 15 -sS "$url?page=[$1-$2]" \
    -o "$dir/#1" -w '%{http_code}\n' >> "$dir/status" || :
}
fetch 1 1
pages=$(jq -es '
  select(length==1) | .[0] | objects | .data | objects | .pages |
  numbers | select(.>=1 and .<=2147483647 and floor==.) | floor
' "$dir/1" 2>/dev/null || echo 1)
if ((pages>1)); then fetch 2 "$pages"; fi
bash assemble.sh "$dir" "$pages"

#!/usr/bin/env bash
set -euo pipefail
mapfile -t statuses < "$1/status"
for ((page=1;page<=$2;page++)); do
  http=${statuses[page-1]:-000}
  if [[ $http == 200 ]] && jq -ces 'select(length==1)|.[0]|objects' "$1/$page" 2>/dev/null; then
    continue
  fi
  printf '{"http":"%s"}\n' "$http"
done | jq -s -f inventory.jq

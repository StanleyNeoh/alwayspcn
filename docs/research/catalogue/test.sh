#!/bin/bash
set -eu
result=$(echo '{"code":0,"data":{"pages":2,"totalRowCount":2,"datasets":[{"datasetId":"a","format":"KML"}]}}
{"code":0,"data":{"pages":2,"totalRowCount":2,"datasets":[{"datasetId":"b","format":"CSV"}]}}' | jq -s -f inventory.jq)
jq -e '.complete and ([.records[].format] == ["KML","CSV"])' <<<"$result"
result=$(echo '{"code":0,"data":{"pages":2,"totalRowCount":2,"datasets":[{"datasetId":"a","format":"KML"}]}}
{"code":0,"data":{"pages":2,"totalRowCount":2,"datasets":[{"datasetId":"a","format":"KML"}]}}' | jq -s -f inventory.jq)
jq -e '(.complete|not) and .duplicates == 1 and (.records|length)==1' <<<"$result"
result=$(echo '{"code":0,"data":{"pages":4,"totalRowCount":4,"datasets":[{"datasetId":"a","format":"GeoJSON"}]}}
{"http":429}
{"http":403}
{"code":0,"data":{"pages":4,"totalRowCount":4,"datasets":[{"datasetId":"b"},{"error":"restricted"}]}}' | jq -s -f inventory.jq)
jq -e '(.complete|not) and [.failures[].page]==[2,3,4] and [.records[].datasetId]==["a","b"]' <<<"$result"
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
printf '200\n503\n200\n' >"$dir/status"
echo '{"code":0,"data":{"pages":3,"totalRowCount":2,"datasets":[{"datasetId":"d"}]}}' >"$dir/1"
echo '<html>' >"$dir/3"
bash assemble.sh "$dir" 3 | jq -e '[.failures[].http]==["503","200"] and (.complete|not)'

#!/bin/sh
# Check only the documented December snapshots.
set -eu
grep -Fx '5 2497 1208 1054' "$1"
grep -Fx 'C03-1 suppressed 2497 2496' "$1"
grep -Fx '161136214 546406719 [] [] 13.565 True' "$1"

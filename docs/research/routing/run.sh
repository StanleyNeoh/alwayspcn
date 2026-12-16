set -eu
for mode in whole parts; do
    trial() {
        taskset -c "${CPU:-0}" prlimit --as=268435456 python trial.py "$1" "$mode" "$2"
    }
    if trial "$1" kill; then exit 1; else test "$?" -eq 137; fi
    test "$(trial "$1" startup)" = "interrupted, skip initialization"
    trial "$1" retry >"$1/$mode.log"
    grep -q '^index ' "$1/$mode.log"
done
python compare.py "$1"

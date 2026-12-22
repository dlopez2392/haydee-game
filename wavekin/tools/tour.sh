#!/bin/sh
# A screenshot sheet of every world: tools/tour.sh <url> <dir>
D=$2; i=0
for at in 60 640 1260 1880; do i=$((i+1)); node "$(dirname "$0")/shot.cjs" "$1" "$D/t$i" ${3:-2,3.4,4.6,6} 390x844 "bot&seed=11&play&at=$at" > "$D/t$i.log" 2>&1 & done; wait
cat "$D"/t?.log | grep -v "GL Driver\|^ERR"
for i in 1 2 3 4; do "$(dirname "$0")/sheet.sh" "$D/tour$i.png" $(ls -v "$D"/t$i-*.png); done

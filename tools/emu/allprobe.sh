# Category-list probe (FOCUS=3): opens one category list and keeps a running copy of the
# phone's log and a picture every 2 seconds on the test machine, so the last moments before
# the test phone stops are kept. Reads only.
ms(){ a=$(timeout 15 adb shell cat /proc/meminfo 2>/dev/null | grep MemAvailable | tr -s ' ' | cut -d' ' -f2); p=$(timeout 20 adb shell dumpsys meminfo host.exp.exponent 2>/dev/null | grep "TOTAL PSS" | tr -s ' ' | cut -d' ' -f4); echo "mem $1 avail=${a}kB app=${p}kB"; }
echo "==ALLPROBE START"
run warm "" 1 25
run home "/--/?start=home" 1 20
sleep 70; ms home_loaded
adb logcat -c || true
( adb logcat -v time > /tmp/lc_stream.txt 2>&1 ) &
LCP=$!
( i=0; while [ $i -lt 45 ]; do adb exec-out screencap -p > "shots/and_lc_t$(printf %02d $i).png" 2>/dev/null || break; i=$((i+1)); sleep 2; done ) &
SHP=$!
echo "==ONE CATEGORY"
echo "hide part: ${HIDE:-none}"
LC=home-kitchen; case "${HIDE:-}" in lc-*) LC="${HIDE#lc-}"; HIDE="";; esac
echo "collection: $LC"
if [ "${HIDE:-}" = p99 ]; then run kit "/--/?start=pstore&pv=99" 0; else run kit "/--/?start=lcol&lc=$LC${HIDE:+&hide=$HIDE}" 0; fi
for i in $(seq 1 12); do sleep 5; ms kit_$i; done
kill $SHP 2>/dev/null || true; kill $LCP 2>/dev/null || true
echo "==STREAM size $(wc -l < /tmp/lc_stream.txt) lines"
echo "==STREAM key lines"; grep -iE "ReactNativeJS|chromium|lowmemory|lmkd|kill|crash|fatal|died|ANR|renderer|OutOfMemory|gfx|EGL|GL_OUT|exponent" /tmp/lc_stream.txt | tail -80
echo "==STREAM last lines"; tail -40 /tmp/lc_stream.txt
for f in shots/and_lc_t*.png; do [ -s "$f" ] || rm -f "$f"; done
echo "==ALIVE"; adb shell getprop sys.boot_completed || echo "emulator gone"

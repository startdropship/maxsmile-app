# Live catalogue check (FOCUS=2): how many store products the app reaches on the phone,
# search for products that were never in the bundled copy, opening them by link and asking
# the product assistant, then a deep scroll through the store list. Reads only.
swc(){ name=$1; n=$2; for i in $(seq 1 $n); do adb shell input swipe $((W/2)) $((H*80/100)) $((W/2)) $((H*25/100)) 450 || true; sleep 3; [ $((i % 5)) = 0 ] && cap "shots/and_${name}_s$i.png"; done; }
mem(){ echo "==MEM $1"; timeout 30 adb shell dumpsys meminfo host.exp.exponent | grep -E "TOTAL PSS|TOTAL RSS" | head -2; timeout 20 adb shell cat /proc/meminfo | grep -E "MemAvailable" || true; }
echo "==CATALOG START"
adb logcat -c || true
run warm "" 1 25
run home "/--/?start=home" 1 20
sleep 75; cap shots/and_cat_home_late.png
echo "==CATALOG LOG after start"; timeout 30 adb logcat -d -s ReactNativeJS:V | grep -o "\[catalog\].*" | tail -3
mem loaded
echo "==SEARCH"
for q in "heel socks" "tennis trainer" "crack sealant" "eyebrow pen" "screw hooks"; do
  qq=$(echo "$q" | sed 's/ /+/g'); run "s_${qq//+/_}" "/--/?start=search&q=$qq" 1 14
done
echo "==OPEN by link and ASK"
for h in anti-crack-silicone-heel-socks rebound-tennis-trainer-set-with-wilson-tennis-ball invisible-leakage-repair-crack-sealant microblading-eyebrow-contouring-pen; do
  n=$(echo "$h" | cut -c1-18); run "p_$n" "/--/?start=home&ph=$h&aq=1" 0
  for i in 0 2 4 6 8; do sleep 5; cap "shots/and_p_${n}_q$i.png"; done
done
echo "==CATEGORIES"
run cats "/--/?start=cats" 1 25
swc catg 10
echo "==DEEP all products"
run all "/--/?start=lcol&lc=all" 1 15
sleep 20; mem all_open
swc deep 20
echo "==CATALOG LOG end"; timeout 30 adb logcat -d -s ReactNativeJS:V | grep -o "\[catalog\].*" | tail -3
mem end
adb shell am force-stop host.exp.exponent || true
echo "==ALIVE"; adb shell getprop sys.boot_completed || echo "emulator gone"

# Live catalogue check (FOCUS=2): how many store products the app reaches on the phone,
# a deep scroll through the whole store list, search for products that were never in the
# bundled copy, opening them by link and asking the product assistant. Reads only.
swc(){ name=$1; n=$2; for i in $(seq 1 $n); do adb shell input swipe $((W/2)) $((H*85/100)) $((W/2)) $((H*15/100)) 300 || true; sleep 2; [ $((i % 5)) = 0 ] && cap "shots/and_${name}_s$i.png"; done; }
echo "==CATALOG START"
adb logcat -c || true
run warm "" 1 25
run home "/--/?start=home" 1 20
sleep 60; cap shots/and_cat_home_late.png
echo "==CATALOG LOG after start"; timeout 30 adb logcat -d -s ReactNativeJS:V | grep -o "\[catalog\].*" | tail -4
echo "==CATEGORIES"
run cats "/--/?start=cats" 1 25
swc catg 15
echo "==DEEP all products"
run all "/--/?start=lcol&lc=all" 1 15
swc deep 40
echo "==SEARCH"
for q in "heel socks" "tennis trainer" "crack sealant" "eyebrow pen" "bottle brush" "screw hooks"; do
  qq=$(echo "$q" | sed 's/ /+/g'); run "s_${qq//+/_}" "/--/?start=search&q=$qq" 1 14
done
echo "==OPEN by link and ASK"
for h in anti-crack-silicone-heel-socks rebound-tennis-trainer-set-with-wilson-tennis-ball invisible-leakage-repair-crack-sealant silicone-bottle-cleaning-brush-with-long-handle; do
  n=$(echo "$h" | cut -c1-18); run "p_$n" "/--/?start=home&ph=$h&aq=1" 0
  for i in 0 1 2 3 4 5 6 7 8 9; do sleep 3; cap "shots/and_p_${n}_q$i.png"; done
done
echo "==CATALOG LOG end"; timeout 30 adb logcat -d -s ReactNativeJS:V | grep -o "\[catalog\].*" | tail -6
echo "==MEM"; timeout 30 adb shell dumpsys meminfo host.exp.exponent | grep -E "TOTAL PSS|TOTAL RSS" | head -3
adb shell am force-stop host.exp.exponent || true
echo "==ALIVE"; adb shell getprop sys.boot_completed || echo "emulator gone"

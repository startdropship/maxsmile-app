# All-products probe (FOCUS=3): opens one category list, then the all-products list, and
# samples the phone's free memory and the app's memory every few seconds. Reads only.
ms(){ a=$(timeout 15 adb shell cat /proc/meminfo 2>/dev/null | grep MemAvailable | tr -s ' ' | cut -d' ' -f2); p=$(timeout 20 adb shell dumpsys meminfo host.exp.exponent 2>/dev/null | grep "TOTAL PSS" | tr -s ' ' | cut -d' ' -f4); echo "mem $1 avail=${a}kB app=${p}kB"; }
echo "==ALLPROBE START"
run warm "" 1 25
run home "/--/?start=home" 1 20
sleep 70; ms home_loaded
echo "==ONE CATEGORY"
run kit "/--/?start=lcol&lc=home-kitchen" 1 10
for i in 1 2 3 4 5 6; do sleep 5; ms kit_$i; done; cap shots/and_kit_late.png
echo "==ALL PRODUCTS"
run all "/--/?start=lcol&lc=all" 0
for i in $(seq 1 18); do sleep 4; ms all_$i; [ $((i % 3)) = 0 ] && cap "shots/and_all_t$i.png"; done
echo "==LOG"; timeout 30 adb logcat -d -s ReactNativeJS:V chromium:V | grep -v "^-" | tail -30
echo "==ALIVE"; adb shell getprop sys.boot_completed || echo "emulator gone"

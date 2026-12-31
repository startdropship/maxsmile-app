#!/bin/bash
# AUDIT run (branch audit-dec31 only): every screen of the release APK, with timings, memory,
# frame stats, permissions and an offline test. Read only: places no order, types no personal data.
set -u
mkdir -p shots
adb wait-for-device
PKG=in.maxsmile.app
echo "==APK SIZE"; ls -la /tmp/app.apk
adb install -r -g /tmp/app.apk || { echo "install failed"; exit 0; }
adb logcat -G 8M || true; adb logcat -c || true
HANDLE=electric-usb-rechargeable-citrus-juicer
cap(){ timeout 40 adb exec-out screencap -p > "shots/$1.png"; [ -s "shots/$1.png" ] || { sleep 5; timeout 40 adb exec-out screencap -p > "shots/$1.png"; }; }
dump(){ timeout 30 adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; timeout 20 adb shell cat /sdcard/u.xml | tr '>' '\n'; }
texts(){ dump | grep -oE '(text|content-desc)="[^"]{2,}"' | sed -E 's/^(text|content-desc)="//; s/"$//' | awk '!s[$0]++' | head -${1:-60} | tr '\n' '|'; echo; }
tap(){ b=$(dump | grep -iE "(text|content-desc)=\"[^\"]*$1" | grep -o 'bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' | head -1 | grep -o '[0-9]*')
  [ -n "$b" ] || { echo "not found: $1"; return 1; }; set -- $b; adb shell input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 )); echo "tapped: $1"; }
link(){ adb shell "am start -a android.intent.action.VIEW -d 'maxsmile://?$1' $PKG" >/dev/null 2>&1 || echo "link failed: $1"; }
alive(){ adb shell pidof $PKG >/dev/null && echo "app running" || echo "APP NOT RUNNING after $1"; }
SZ=$(adb shell wm size | grep -o '[0-9]*x[0-9]*' | tail -1); W=${SZ%x*}; H=${SZ#*x}
swipe(){ adb shell input swipe $((W/2)) $((H*3/4)) $((W/2)) $((H/4)) 350; sleep 2; }
# seconds until a price (₹) shows on screen, polled
waitprice(){ t0=$(date +%s%N); for i in $(seq 1 40); do if dump | grep -q '₹'; then echo "$(( ($(date +%s%N)-t0)/1000000 )) ms"; return; fi; sleep 1; done; echo "no price after 40+ s"; }

echo "==COLD START 1"
T=$(date +%s%N); adb shell am start -W -n $PKG/.MainActivity 2>&1 | grep -E "TotalTime|WaitTime|Status"
echo -n "first price on screen after launch: "; waitprice; echo "(from launch: $(( ($(date +%s%N)-T)/1000000 )) ms)"
sleep 8; cap a01_home_top; echo "HOME TEXT:"; texts 80
swipe; cap a02_home_2; swipe; cap a03_home_3; swipe; cap a04_home_4; swipe; cap a05_home_5
echo "==FRAMES after home scroll"; adb shell dumpsys gfxinfo $PKG | grep -E "Total frames|Janky|50th|90th|95th|99th" | head -8
echo "==MEMORY"; adb shell dumpsys meminfo $PKG | grep -E "TOTAL PSS|TOTAL RSS|TOTAL:" | head -3

for s in cats mega search wish videos refer points ret orders; do
  echo "==SCREEN $s"; link "start=$s"; sleep 9; cap "b_$s"; texts 45; alive $s
done
echo "==SEARCH juicer"; link "start=search&q=juicer"; sleep 14; cap b_search_juicer; texts 30

echo "==PRODUCT"; link "start=home&ph=$HANDLE"; echo -n "product price: "; waitprice; sleep 4; cap c01_product; texts 70
swipe; cap c02_product_2; swipe; cap c03_product_3; swipe; cap c04_product_4; swipe; cap c05_product_5
echo "==PRODUCT 2 (best seller)"; link "start=home&ph=washing-machine-turbine-washer"; sleep 12; cap c06_product_b; texts 40

echo "==CART"; link "start=cart&add=$HANDLE"; sleep 12; cap d01_cart; texts 60; swipe; cap d02_cart_2
echo "==CHECKOUT"; adb logcat -c || true
T=$(date +%s%N)
tap "Proceed to checkout" || { swipe; tap "Proceed to checkout"; }
for s in 5 10 20 35; do sleep 5; [ $s -ge 10 ] && sleep $(( s==10?0:(s==20?5:10) )); cap "d_checkout_${s}s"; done
timeout 20 adb logcat -d | grep -oE "\[cotime\].*|\[checkout\].*" | head -14; alive checkout
adb shell input keyevent KEYCODE_BACK; sleep 4; cap d09_after_back; alive back

echo "==ACCOUNT"; link "start=home"; sleep 5; tap "Account" || tap "account" || tap "Profile"; sleep 7; cap e01_account; texts 50
adb shell input keyevent KEYCODE_BACK; sleep 3
echo "==SIGN IN"; link "start=orders"; sleep 6; tap "Sign in" || tap "Log in" || tap "Continue"; sleep 6; cap e02_signin; texts 40
adb shell input keyevent KEYCODE_BACK; sleep 3

echo "==OFFLINE"; adb shell svc wifi disable; adb shell svc data disable; sleep 4
link "start=home&ph=washing-machine-turbine-washer"; sleep 10; cap f01_offline_product; texts 25
adb shell am force-stop $PKG; sleep 2; adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 20; cap f02_offline_cold; texts 25
adb shell svc wifi enable; adb shell svc data enable; sleep 6

echo "==COLD START 2 (after force stop)"; adb shell am force-stop $PKG; sleep 3
T=$(date +%s%N); adb shell am start -W -n $PKG/.MainActivity 2>&1 | grep -E "TotalTime|WaitTime"
echo -n "first price: "; waitprice
echo "==BACK BUTTON from home"; sleep 4; adb shell input keyevent KEYCODE_BACK; sleep 3; adb shell dumpsys activity activities | grep -E "topResumedActivity" | head -1

echo "==PERMISSIONS"; adb shell dumpsys package $PKG | grep -E "android.permission|granted=true" | grep -oE "[a-zA-Z_.]+permission\.[A-Z_]+" | sort -u
echo "==VERSION"; adb shell dumpsys package $PKG | grep -E "versionCode|versionName|targetSdk|minSdk" | head -3
echo "==STORAGE"; adb shell du -sh /data/data/$PKG 2>/dev/null || adb shell dumpsys diskstats | grep -i maxsmile | head -3
echo "==CRASH CHECK"
adb logcat -b crash -d | head -40
adb logcat -d | grep -E "FATAL EXCEPTION|ReactNativeJS.*(TypeError|ReferenceError|Unhandled|Error)" | head -20
alive end

#!/bin/bash
# Checkout open time on a release APK: 3 cold opens (app freshly started) and 3 warm opens
# (checkout closed and opened again), each from the cart after 8 seconds there, the way a shopper
# looks at the cart first. Reads the app's own [cotime] log lines. Places no order, types nothing.
set -u
mkdir -p shots
adb wait-for-device
adb install -r -g /tmp/app.apk || { echo "install failed"; exit 0; }
adb logcat -G 8M || true
PKG=in.maxsmile.app
HANDLE=electric-usb-rechargeable-citrus-juicer
dump(){ timeout 30 adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; timeout 20 adb shell cat /sdcard/u.xml | tr '>' '\n'; }
tap(){ b=$(dump | grep -iE "(text|content-desc)=\"[^\"]*$1" | grep -o 'bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' | head -1 | grep -o '[0-9]*')
  [ -n "$b" ] || { echo "not found: $1"; return 1; }; set -- $b; adb shell input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 )); }
link(){ adb shell "am start -a android.intent.action.VIEW -d 'maxsmile://?$1' $PKG" >/dev/null 2>&1; }
SZ=$(adb shell wm size | grep -o '[0-9]*x[0-9]*' | tail -1); W=${SZ%x*}; H=${SZ#*x}
one(){ # $1 = label
  adb logcat -c || true
  tap "Proceed to checkout" || { adb shell input swipe $((W/2)) $((H*3/4)) $((W/2)) $((H/3)) 300; sleep 2; tap "Proceed to checkout"; }
  sleep 22
  L=$(timeout 20 adb logcat -d | grep -oE "\[cotime\].*")
  O=$(echo "$L" | grep -oE "opened [0-9]+ms|checkout shown [0-9]+ms|^\[cotime\] opened.*" | head -1)
  echo "==RESULT $1: $(echo "$L" | grep -E "tap|already|items in cart|code on cart|opened|shown|timeout|error" | tr '\n' ' ' | cut -c1-900)"
}
for i in 1 2 3; do
  adb shell am force-stop $PKG; sleep 2
  adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 35
  link "start=cart&add=$HANDLE"; sleep 8
  one "cold $i"; [ $i = 1 ] && timeout 40 adb exec-out screencap -p > shots/cotime_cold1.png
  adb shell input keyevent KEYCODE_BACK; sleep 6
  one "warm $i"
  adb shell input keyevent KEYCODE_BACK; sleep 3
done
timeout 20 adb logcat -d | grep -oE "\[cotime\] (prepped|preperr).*" | head -6
adb shell pidof $PKG >/dev/null && echo "app running" || echo "APP NOT RUNNING"

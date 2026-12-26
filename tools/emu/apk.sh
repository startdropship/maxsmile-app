#!/bin/bash
# Release APK check: install, open, browse, cart, account. No order is placed.
set -u
mkdir -p shots
adb wait-for-device
adb install -r -g /tmp/app.apk || { echo "install failed"; exit 0; }
adb logcat -c || true
PKG=in.maxsmile.app
cap(){ timeout 40 adb exec-out screencap -p > "$1"; [ -s "$1" ] || { sleep 5; timeout 40 adb exec-out screencap -p > "$1"; }; }
tapText(){ timeout 30 adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1 || return 1
  b=$(timeout 20 adb shell cat /sdcard/u.xml | tr '>' '\n' | grep -E "(text|content-desc)=\"$1\"" | grep -o 'bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' | head -1 | grep -o '[0-9]*')
  [ -n "$b" ] || return 1; set -- $b; adb shell input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 )); echo "tapped $1"; }
T0=$(date +%s)
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
for i in 1 2 3; do sleep 10; cap shots/apk_open_$i.png; done
echo "opened after $(( $(date +%s) - T0 ))s"
SZ=$(adb shell wm size | grep -o '[0-9]*x[0-9]*' | tail -1); W=${SZ%x*}; H=${SZ#*x}
adb shell input swipe $((W/2)) $((H*3/4)) $((W/2)) $((H/4)) 400; sleep 3; cap shots/apk_scroll.png
adb shell input tap $((W/4)) $((H/2)); sleep 8; cap shots/apk_tap.png
adb shell input keyevent 4; sleep 4; cap shots/apk_back.png
tapText "Account" || tapText "Profile" || true; sleep 6; cap shots/apk_account.png
tapText "Cart" || true; sleep 6; cap shots/apk_cart.png
echo "== crash check"
adb logcat -d | grep -E "FATAL EXCEPTION|AndroidRuntime: |ReactNativeJS.*(Error|error)|Unhandled" | head -40
adb shell pidof $PKG >/dev/null && echo "app still running" || echo "app NOT running"

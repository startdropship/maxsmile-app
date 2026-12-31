#!/bin/bash
# AUDIT RE-TEST (branch audit-dec31 only): checks the Dec 31 audit fixes on a release APK.
# Read only: places no order, types nothing.
set -u
mkdir -p shots
adb wait-for-device
PKG=in.maxsmile.app
adb install -r -g /tmp/app.apk || { echo "install failed"; exit 0; }
cap(){ timeout 40 adb exec-out screencap -p > "shots/$1.png"; }
dump(){ timeout 30 adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; timeout 20 adb shell cat /sdcard/u.xml | tr '>' '\n'; }
texts(){ dump | grep -oE '(text|content-desc)="[^"]{2,}"' | sed -E 's/^(text|content-desc)="//; s/"$//' | awk '!s[$0]++' | head -${1:-60} | tr '\n' '|'; echo; }
link(){ adb shell "am start -a android.intent.action.VIEW -d 'maxsmile://?$1' $PKG" >/dev/null 2>&1 || echo "link failed: $1"; }
waitprice(){ t0=$(date +%s%N); for i in $(seq 1 40); do if dump | grep -q '₹'; then echo "$(( ($(date +%s%N)-t0)/1000000 )) ms"; return; fi; sleep 1; done; echo "no price after 40+ s"; }
echo "==VERSION"; adb shell dumpsys package $PKG | grep -E "versionCode|versionName" | head -2
echo "==COLD START"; adb shell am start -W -n $PKG/.MainActivity 2>&1 | grep -E "TotalTime"; echo -n "first price: "; waitprice
sleep 10; cap r01_home
echo "==THEME BUTTON (must be absent)"; dump | grep -c 'text="Theme"' || true
echo "==MEGA"; link "start=mega"; sleep 9; cap r02_mega; texts 20
echo "==TEST LINK ord=detail (must NOT show sample orders)"; link "ord=detail"; sleep 12; cap r03_ordlink; texts 30
echo "==TEST LINK acc=home (must NOT show sample account)"; link "acc=home"; sleep 10; cap r04_acclink; texts 30
echo "==ORDERS TAB"; link "start=orders"; sleep 8; cap r05_orders; texts 20
echo "==PERMISSIONS"; adb shell dumpsys package $PKG | grep -oE "android.permission\.[A-Z_]+|com.google.android.gms.permission\.[A-Z_]+" | sort -u
echo "==CRASH CHECK"; adb logcat -b crash -d | head -20
adb shell pidof $PKG >/dev/null && echo "app running" || echo "APP NOT RUNNING"

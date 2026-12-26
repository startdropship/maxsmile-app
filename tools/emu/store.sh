#!/bin/bash
# Google Play phone screenshots from a release APK: home, offers, categories, a category, product,
# frequently bought together, cart and videos. Places no order, types nothing.
set -u
mkdir -p shots
adb wait-for-device
adb install -r -g /tmp/app.apk || { echo "install failed"; exit 0; }
PKG=in.maxsmile.app
HANDLE=electric-usb-rechargeable-citrus-juicer
cap(){ timeout 40 adb exec-out screencap -p > "shots/$1.png"; [ -s "shots/$1.png" ] || { sleep 5; timeout 40 adb exec-out screencap -p > "shots/$1.png"; }; echo "shot $1"; }
dump(){ timeout 30 adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; timeout 20 adb shell cat /sdcard/u.xml | tr '>' '\n'; }
tap(){ b=$(dump | grep -iE "(text|content-desc)=\"[^\"]*$1" | grep -o 'bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' | head -1 | grep -o '[0-9]*')
  [ -n "$b" ] || { echo "not found: $1"; return 1; }; set -- $b; adb shell input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 )); }
link(){ adb shell "am start -a android.intent.action.VIEW -d 'maxsmile://?$1' $PKG" >/dev/null 2>&1; }
SZ=$(adb shell wm size | grep -o '[0-9]*x[0-9]*' | tail -1); W=${SZ%x*}; H=${SZ#*x}
up(){ adb shell input swipe $((W/2)) $((H*3/4)) $((W/2)) $((H*3/4-$1)) 500; sleep 4; }
# clean status bar for store pictures
adb shell settings put global sysui_demo_allowed 1; adb shell am broadcast -a com.android.systemui.demo -e command enter >/dev/null
adb shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 0941 >/dev/null
adb shell am broadcast -a com.android.systemui.demo -e command battery -e level 100 -e plugged false >/dev/null
adb shell am broadcast -a com.android.systemui.demo -e command notifications -e visible false >/dev/null
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 45
cap store_1_home
up 900; cap store_2_offers
link "start=cats"; sleep 10; cap store_3_categories
tap "Kitchen" && { sleep 12; cap store_4_kitchen; }
link "start=home&ph=$HANDLE"; sleep 14; cap store_5_product
up 1400; cap store_6_together
link "start=cart&add=$HANDLE"; sleep 12; cap store_7_cart
link "start=videos"; sleep 12; cap store_8_videos
adb shell pidof $PKG >/dev/null && echo "app running" || echo "APP NOT RUNNING"

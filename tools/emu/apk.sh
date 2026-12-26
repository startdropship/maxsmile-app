#!/bin/bash
# Release APK check: install, open, product page, cart, checkout, orders tab (sign-in screen) and
# account. Uses only the app's public links and taps; places no order and types nothing.
set -u
mkdir -p shots
adb wait-for-device
adb install -r -g /tmp/app.apk || { echo "install failed"; exit 0; }
adb logcat -G 8M || true; adb logcat -c || true
# Firebase Analytics: send events at once (debug view) and log each one, to check they leave the app
adb shell setprop debug.firebase.analytics.app in.maxsmile.app || true
adb shell setprop log.tag.FA VERBOSE || true; adb shell setprop log.tag.FA-SVC VERBOSE || true
# keepfa copies the Firebase lines before each log clear, so no event is lost
: > /tmp/fa.log
keepfa(){ timeout 20 adb logcat -d -v brief -s FA-SVC:V FA:V >> /tmp/fa.log 2>/dev/null || true; }
PKG=in.maxsmile.app
HANDLE=electric-usb-rechargeable-citrus-juicer
cap(){ timeout 40 adb exec-out screencap -p > "$1"; [ -s "$1" ] || { sleep 5; timeout 40 adb exec-out screencap -p > "$1"; }; }
dump(){ timeout 30 adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; timeout 20 adb shell cat /sdcard/u.xml | tr '>' '\n'; }
# taps the first element whose text or description contains the words
tap(){ b=$(dump | grep -iE "(text|content-desc)=\"[^\"]*$1" | grep -o 'bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' | head -1 | grep -o '[0-9]*')
  [ -n "$b" ] || { echo "not found: $1"; return 1; }; set -- $b; adb shell input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 )); echo "tapped: $1 $2"; }
link(){ adb shell "am start -a android.intent.action.VIEW -d 'maxsmile://?$1' $PKG" >/dev/null 2>&1 || echo "link failed: $1"; }
alive(){ adb shell pidof $PKG >/dev/null && echo "app running" || echo "APP NOT RUNNING after $1"; }
SZ=$(adb shell wm size | grep -o '[0-9]*x[0-9]*' | tail -1); W=${SZ%x*}; H=${SZ#*x}

echo "==OPEN"; T0=$(date +%s)
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
sleep 45; cap shots/apk_1_home.png; alive open

echo "==PRODUCT (link while the app is open)"; keepfa; adb logcat -c || true
link "start=home&ph=$HANDLE"; sleep 12; cap shots/apk_2_product.png
timeout 20 adb logcat -d | grep -E "ActivityTaskManager|ActivityManager: (Start|Kill|Process)|AndroidRuntime|ReactNativeJS|$PKG" | grep -v uiautomator | tail -20
adb shell dumpsys activity activities | grep -E "mResumedActivity|topResumedActivity" | head -2
echo "==PRODUCT (link while the app is in the background)"; adb shell input keyevent KEYCODE_HOME; sleep 3; keepfa; adb logcat -c || true
link "start=home&ph=$HANDLE"; sleep 12; cap shots/apk_2_product_bg.png
timeout 20 adb logcat -d | grep -E "ActivityTaskManager|ActivityManager: (Start|Kill|Process)|AndroidRuntime|ReactNativeJS|$PKG" | grep -v uiautomator | tail -12
adb shell dumpsys activity activities | grep -E "mResumedActivity|topResumedActivity" | head -2
alive product

echo "==CART"; link "start=cart&add=$HANDLE"; sleep 12; cap shots/apk_3_cart.png; alive cart

echo "==CHECKOUT"; keepfa; adb logcat -c || true
tap "Proceed to checkout" || { adb shell input swipe $((W/2)) $((H*3/4)) $((W/2)) $((H/3)) 300; sleep 2; tap "Proceed to checkout"; }
echo "==HOST MEMORY"; free -m | head -2
for s in 10 25 45; do sleep $(( s == 10 ? 10 : (s == 25 ? 15 : 20) )); cap shots/apk_4_checkout_${s}s.png; done
timeout 20 adb logcat -d | grep -oE "\[cotime\].*|\[checkout\].*" | head -14; alive checkout
adb shell input keyevent KEYCODE_BACK; sleep 4; cap shots/apk_5_after_back.png; alive back

echo "==ORDERS"; link "start=home"; sleep 6
tap "Orders" && { sleep 8; cap shots/apk_6_orders.png; }; alive orders
echo "==ACCOUNT"; adb shell input keyevent KEYCODE_BACK; sleep 3; link "start=home"; sleep 5
tap "account" || tap "Account" || tap "Profile"; sleep 6; cap shots/apk_7_account.png; alive account

echo "==ANALYTICS EVENTS"
sleep 8; keepfa
grep -oE "Logging event: origin=[a-z]+,name=[a-z_]+" /tmp/fa.log | sort | uniq -c
echo "-- event details (first 25)"
grep -E "Logging event: origin=app" /tmp/fa.log | sed -E "s/^.*name=//; s/(.{300}).*/\1/" | head -25
echo "-- uploads"; grep -cE "Successful upload" /tmp/fa.log || true
echo "==PUSH"
adb logcat -d | grep -iE "ExpoPushToken|FirebaseMessaging|push token" | tail -5
echo "==CRASH CHECK"
adb logcat -b crash -d | head -40
adb logcat -d | grep -E "FATAL EXCEPTION|ReactNativeJS.*(TypeError|ReferenceError|Unhandled)" | head -20
alive end

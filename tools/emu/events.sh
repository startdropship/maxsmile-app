#!/bin/bash
# Analytics events on a release APK: search, product, add, remove, cart, checkout (with the app's
# first-order code). Reads Firebase's own log to see each event and Google's answer to the upload.
# Places no order and types nothing. Push: only looks at what the phone logs about messaging.
set -u
mkdir -p shots
adb wait-for-device
adb install -r -g /tmp/app.apk || { echo "install failed"; exit 0; }
adb logcat -G 16M || true; adb logcat -c || true
PKG=in.maxsmile.app
adb shell setprop debug.firebase.analytics.app $PKG
adb shell setprop log.tag.FA VERBOSE; adb shell setprop log.tag.FA-SVC VERBOSE
HANDLE=electric-usb-rechargeable-citrus-juicer
cap(){ timeout 40 adb exec-out screencap -p > "$1"; }
link(){ adb shell "am start -a android.intent.action.VIEW -d 'maxsmile://?$1' $PKG" >/dev/null 2>&1; }
SZ=$(adb shell wm size | grep -o '[0-9]*x[0-9]*' | tail -1); W=${SZ%x*}; H=${SZ#*x}
tap(){ timeout 30 adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; timeout 20 adb shell cat /sdcard/u.xml > /tmp/u.xml
  xy=$(python3 -I tools/emu/uipick.py /tmp/u.xml $W $H tap "$1" page) && { adb shell input tap $xy; echo "tapped: $1 at $xy"; } || echo "not found: $1"; }
adb shell dumpsys package $PKG | grep -E "versionCode|versionName" | head -2
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 40
echo "==SEARCH"; link "start=search&q=juicer"; sleep 14; cap shots/ev_1_search.png
echo "==ADD, REMOVE"; tap '^Add to cart$'; sleep 4; cap shots/ev_2_added.png; tap '^Remove one$'; sleep 4; cap shots/ev_3_removed.png
echo "==PRODUCT, CART"; link "start=home&ph=$HANDLE"; sleep 12; link "start=cart&add=$HANDLE"; sleep 14; cap shots/ev_4_cart.png
echo "==CHECKOUT"; tap '^Proceed to checkout'; sleep 25; cap shots/ev_5_checkout.png
sleep 8
adb logcat -d -v brief -s FA-SVC:V FA:V > /tmp/fa.log
echo "==EVENTS"; grep -oE "Logging event: origin=[a-z]+,name=[a-z_]+" /tmp/fa.log | sort | uniq -c
echo "==DETAILS"; grep -E "Logging event: origin=app" /tmp/fa.log | sed -E 's/^.*name=//' | cut -c1-600
echo "==UPLOADS ok $(grep -cE 'Successful upload' /tmp/fa.log) failed $(grep -ciE 'upload failed|Network upload failed' /tmp/fa.log)"
echo "==MESSAGING"; adb logcat -d | grep -iE "FirebaseMessaging|FirebaseInstallations|FirebaseApp|FCM" | cut -c1-240 | tail -8
adb shell dumpsys notification | grep -A3 "NotificationChannel{mId='orders'" | cut -c1-200 | head -4
echo "==CRASH"; adb logcat -b crash -d | head -20
adb shell pidof $PKG >/dev/null && echo "app running" || echo "APP NOT RUNNING"

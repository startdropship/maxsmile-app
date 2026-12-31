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
at(){ adb shell input tap $((W*$1/1000)) $((H*$2/1000)); echo "tapped $3"; } # positions read from the pictures of the first run
adb shell dumpsys package $PKG | grep -E "versionCode|versionName" | head -2
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 40
echo "==SEARCH"; link "start=search&q=juicer"; sleep 14; cap shots/ev_1_search.png
echo "==ADD, REMOVE"; at 408 428 "ADD on a card"; sleep 4; cap shots/ev_2_added.png
echo "==PRODUCT, CART"; link "start=home&ph=$HANDLE"; sleep 12; link "start=cart&add=$HANDLE"; sleep 14; cap shots/ev_4_cart.png
echo "==LEAVE AND OPEN THE CART AGAIN"; link "start=home"; sleep 6; link "start=cart"; sleep 6
at 436 693 "plus"; sleep 3; at 300 693 "minus"; sleep 4; cap shots/ev_4b_cart.png
echo "==CHECKOUT"; at 600 940 "Proceed to checkout"; sleep 25; cap shots/ev_5_checkout.png
sleep 8
adb logcat -d -v brief -s FA-SVC:V FA:V > /tmp/fa.log
echo "==EVENTS"; grep -oE "Logging event: origin=[a-z]+,name=[a-z_]+" /tmp/fa.log | sort | uniq -c
echo "==DETAILS"; grep -E "Logging event: origin=app" /tmp/fa.log | sed -E 's/^.*name=//' | cut -c1-600
echo "==UPLOADS ok $(grep -cE 'Successful upload' /tmp/fa.log) failed $(grep -ciE 'upload failed|Network upload failed' /tmp/fa.log)"
echo "==MESSAGING, first start"; adb logcat -d | grep -E "FirebaseMessaging|FirebaseInstallations|Firebase-Installations|FirebaseInstanceId|GCM *:|FCM Regist" | cut -c1-300 | head -20
adb shell am force-stop $PKG; adb logcat -c; adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 25
echo "==MESSAGING, second start"; adb logcat -d | grep -E "FirebaseMessaging|FirebaseInstallations|Firebase-Installations|FirebaseInstanceId|GCM *:|FCM Regist|$(adb shell pidof $PKG).*(oken|IOException|SERVICE_|AUTHENT)" | cut -c1-300 | head -25
adb shell dumpsys package com.google.android.gms | grep -m1 versionName
adb shell dumpsys notification | grep -A3 "NotificationChannel{mId='orders'" | cut -c1-200 | head -4
echo "==CRASH"; adb logcat -b crash -d | head -20
adb shell pidof $PKG >/dev/null && echo "app running" || echo "APP NOT RUNNING"

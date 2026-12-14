#!/bin/bash
# Opens the published update in Expo Go on an Android emulator, takes
# screenshots and prints the app's startup log.
set -u
mkdir -p shots
adb wait-for-device
adb shell settings put global window_animation_scale 0 || true
adb shell settings put global transition_animation_scale 0 || true
adb shell settings put global animator_duration_scale 0 || true
echo "installing expo go"
adb install -r -g /tmp/expogo.apk || { echo "install failed"; exit 0; }
adb logcat -c || true
PID=4090caf9-cc3c-4862-a766-e607e544b798
run(){ name=$1; q=$2
  adb shell am force-stop host.exp.exponent || true; sleep 2
  adb shell am start -a android.intent.action.VIEW -d "exp://u.expo.dev/$PID/group/$GROUP$q" host.exp.exponent || true
  for i in $(seq 1 ${3:-4}); do sleep ${4:-20}; adb exec-out screencap -p > "shots/and_${name}_$i.png"; done; }
run home "" 6 20
echo "==LOG start"
adb logcat -d | grep -iE "ReactNativeJS|chromium|AndroidRuntime|FATAL|Exponent|expo|webview|hermes|OutOfMemory|TransactionTooLarge" | grep -v "Choreographer" | tail -250
echo "==LOG end"
run p99 "/--/?start=pstore&pv=99" 2 20
run prod "/--/?start=prod&p=juicer" 2 20

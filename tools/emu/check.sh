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
# 1. Chrome on a plain page, then the app page itself, to tell the emulator apart from the app
python3 -m http.server 8090 --directory tools/out >/dev/null 2>&1 &
adb reverse tcp:8090 tcp:8090 || true
adb shell am start -a android.intent.action.VIEW -d "https://example.com" com.android.chrome || true
sleep 25; timeout 40 adb exec-out screencap -p > shots/and_chrome_plain.png
adb shell am start -a android.intent.action.VIEW -d "http://localhost:8090/app.html" com.android.chrome || true
sleep 40; timeout 40 adb exec-out screencap -p > shots/and_chrome_app.png
sleep 20; timeout 40 adb exec-out screencap -p > shots/and_chrome_app2.png
echo "==DEVICE after chrome: $(adb get-state 2>&1)"
adb shell am force-stop com.android.chrome || true
PID=4090caf9-cc3c-4862-a766-e607e544b798
SZ=$(adb shell wm size | grep -o '[0-9]*x[0-9]*' | tail -1); W=${SZ%x*}; H=${SZ#*x}
# Close Expo Go's one-time developer menu introduction (its Continue button)
cont(){ adb shell input tap $((W/2)) $((H*90/100)) || true; }
run(){ name=$1; q=$2
  adb shell am force-stop host.exp.exponent || true; sleep 2
  adb shell am start -a android.intent.action.VIEW -d "exp://u.expo.dev/$PID/group/$GROUP$q" host.exp.exponent || true
  sleep 12; cont
  for i in $(seq 1 ${3:-4}); do sleep ${4:-20}; timeout 40 adb exec-out screencap -p > "shots/and_${name}_$i.png"; done; }
run home "" 6 20
echo "==TOP"; timeout 20 adb shell dumpsys activity activities | grep -E "mResumedActivity|topResumedActivity" | head -3
echo "==APP LOG"; timeout 60 adb logcat -d | grep -E "ReactNativeJS|AndroidRuntime|FATAL|Fatal signal|lowmemorykiller|has died|exponent|chromium|cr_" | grep -vE "Choreographer|nativeloader|GraphicsEnvironment|AppLinksHosts|IntentFilter" | tail -120
echo "==LOG start"
timeout 60 adb logcat -d | grep -iE "ReactNativeJS|AndroidRuntime|FATAL|Exception|Error|webview|hermes|OutOfMemory|MountItem|FabricUI|Caused by" | grep -vE "Choreographer|AppHibernation|nativeloader|GraphicsEnvironment" | tail -150
echo "==LOG end"
run p99 "/--/?start=pstore&pv=99" 2 20
run prod "/--/?start=prod&p=juicer" 2 20
run winter "/--/?start=home&htab=winter" 1 20
run cart "/--/?start=cart" 1 20

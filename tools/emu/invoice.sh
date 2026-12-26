# Invoice check (FOCUS=16): sample orders (Expo Go only). Opens a taxed order and an order with no
# tax recorded (like the store's older orders), taps Download invoice on each and pictures what opens.
echo "==INVOICE START"; adb logcat -G 8M || true
openOrd(){ adb shell am force-stop host.exp.exponent || true; sleep 2
  adb shell "am start -a android.intent.action.VIEW -d 'exp://u.expo.dev/$PID/group/$GROUP/--/?ord=$1' host.exp.exponent" || true
  sleep 12; cont; sleep 3
  adb shell "am start -a android.intent.action.VIEW -d 'exp://u.expo.dev/$PID/group/$GROUP/--/?ord=$1' host.exp.exponent" || true
  sleep 6; }
swipeUp(){ adb shell input swipe $((W/2)) $((H*3/4)) $((W/2)) $((H/4)) 400; sleep 2; }
tapDesc(){ timeout 30 adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1 || return 1
  b=$(timeout 20 adb shell cat /sdcard/u.xml | tr '>' '\n' | grep -F "content-desc=\"$1" | grep -o 'bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' | head -1 | grep -o '[0-9]*')
  [ -n "$b" ] || return 1; set -- $b; adb shell input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 )); echo "tapped"; }
inv(){ for i in 1 2 3 4; do tapText "Download invoice" && return 0; swipeUp; done; return 1; }
openOrd list; cap shots/and_iv_list.png
for o in "Order #MS160214" "Order #MS122184"; do
  openOrd list
  tapDesc "$o" || { swipeUp; tapDesc "$o"; } && { sleep 5; cap shots/and_iv_${o##*#}_d.png
    inv && { sleep 8; cap shots/and_iv_${o##*#}_inv.png; sleep 4; cap shots/and_iv_${o##*#}_inv2.png; adb shell input keyevent KEYCODE_BACK; sleep 2; } || echo "no invoice button on $o"; } || echo "no row $o"
done
echo "==INVOICE LOG"; timeout 30 adb logcat -d | grep -E "ReactNativeJS.*(Error|error|Warn|invoice)" | grep -v catalog | tail -20
adb shell am force-stop host.exp.exponent || true
echo "==ALIVE"; adb shell getprop sys.boot_completed || echo "emulator gone"

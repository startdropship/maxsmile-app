# Orders check (FOCUS=9): two sample orders (Expo Go only, never the store build). Pictures the
# Orders tab while signed in, the orders sheet, one order's details top to bottom, and the
# cancelled order. Then taps a row on the tab to check it opens that order's details.
echo "==ORDERS START"; adb logcat -G 8M || true
openOrd(){ adb shell am force-stop host.exp.exponent || true; sleep 2
  adb shell "am start -a android.intent.action.VIEW -d 'exp://u.expo.dev/$PID/group/$GROUP/--/?ord=$1' host.exp.exponent" || true
  sleep 12; cont; sleep 3
  adb shell "am start -a android.intent.action.VIEW -d 'exp://u.expo.dev/$PID/group/$GROUP/--/?ord=$1' host.exp.exponent" || true
  sleep 6; echo "== after $1"; timeout 20 adb logcat -d | grep -E "ORDCHK|ORDDBG" | tail -12; }
swipeUp(){ adb shell input swipe $((W/2)) $((H*3/4)) $((W/2)) $((H/4)) 400; sleep 2; }
openOrd tab; cap shots/and_or_tab.png
adb shell input tap $((W*696/1000)) $((H*930/1000)); sleep 4; cap shots/and_or_tab2.png; timeout 20 adb logcat -d | grep -E "ORDDBG" | tail -8
tapText "#MS160214" && { sleep 5; cap shots/and_or_tabtap.png; } || echo "no order row on tab"
openOrd list; cap shots/and_or_list.png
openOrd detail; cap shots/and_or_d1.png
swipeUp; cap shots/and_or_d2.png
swipeUp; cap shots/and_or_d3.png
swipeUp; cap shots/and_or_d4.png
tapText "Download invoice" && { sleep 6; cap shots/and_or_invoice.png; sleep 4; cap shots/and_or_invoice2.png; adb shell input keyevent KEYCODE_BACK; sleep 2; } || echo "no invoice button"
adb shell input keyevent KEYCODE_BACK; sleep 3; cap shots/and_or_back.png
tapText "#MS157602" && { sleep 4; cap shots/and_or_cancel.png; } || echo "no cancelled row"
echo "==ORDERS LOG"; timeout 30 adb logcat -d | grep -E "ORDCHK|ReactNativeJS.*(Error|error|Warn)" | grep -v catalog | tail -30
adb shell am force-stop host.exp.exponent || true
echo "==ALIVE"; adb shell getprop sys.boot_completed || echo "emulator gone"

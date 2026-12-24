# First-order code check (FOCUS=14): opens the checkout 6 times (3 fresh app starts, 3 opens in
# the same session) and logs whether the app handed the code over, whether the store cart
# accepted it, and pictures the checkout's order summary each time. Types nothing and never
# presses a pay or order button.
echo "==COPRICE START"; adb logcat -G 8M || true
link(){ adb shell "am start -a android.intent.action.VIEW -d 'exp://u.expo.dev/$PID/group/$GROUP/--/$1' host.exp.exponent" >/dev/null || true; }
run warm "/--/?start=home" 1 30
for i in 1 2 3; do
  echo "==OPEN fresh$i"; adb logcat -c || true
  adb shell am force-stop host.exp.exponent || true; sleep 2
  link "?start=cart&add=electric-usb-rechargeable-citrus-juicer&co=1"; sleep 12; cont; sleep 30
  cap shots/and_cp_fresh$i.png
  timeout 20 adb logcat -d | grep -o "\[cotime\].*" | head -8
  echo "==OPEN again$i"; adb shell input keyevent KEYCODE_BACK; sleep 25; adb logcat -c || true
  link "?start=cart&co=1"; sleep 35
  cap shots/and_cp_again$i.png
  timeout 20 adb logcat -d | grep -o "\[cotime\].*" | head -8
  adb shell input keyevent KEYCODE_BACK; sleep 3
done
adb shell am force-stop host.exp.exponent || true
echo "==ALIVE"; adb shell getprop sys.boot_completed || echo "emulator gone"

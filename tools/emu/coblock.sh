# Checkout reopen check (FOCUS=15): one fresh open, then four reopens in the same session, to catch
# "Webpage not available" in the checkout frame and see the ₹50 code each time. Also reads the
# checkout host's response headers from this machine (status, framing rules, bot-check marks).
# Types nothing and never presses a pay or order button.
echo "==COBLOCK START"; adb logcat -G 8M || true
for i in 1 2 3; do
  echo "==HDR $i"; curl -s -o /dev/null -D - --max-time 15 https://fastrr-boost-ui.pickrr.com/ | grep -iE "^(HTTP/|server:|x-frame-options:|content-security-policy:|cf-mitigated:|cf-ray:|cross-origin-)" | sed -E 's/(cf-ray: .{6}).*/\1…/I' | cut -c1-200
  sleep 2
done
link(){ adb shell "am start -a android.intent.action.VIEW -d 'exp://u.expo.dev/$PID/group/$GROUP/--/$1' host.exp.exponent" >/dev/null || true; }
run warm "/--/?start=home" 1 30
echo "==OPEN fresh"; adb logcat -c || true
adb shell am force-stop host.exp.exponent || true; sleep 2
link "?start=cart&add=electric-usb-rechargeable-citrus-juicer&co=1"; sleep 12; cont; sleep 30
cap shots/and_cb_fresh.png
timeout 20 adb logcat -d | grep -o "\[cotime\].*" | head -10
for i in 1 2 3 4; do
  adb shell input keyevent KEYCODE_BACK; sleep 20; adb logcat -c || true
  echo "==OPEN again$i"; link "?start=cart&co=1"; sleep 35
  cap shots/and_cb_again$i.png
  timeout 20 adb logcat -d | grep -oE "\[cotime\].*|ERR_[A-Z_]+|net::[A-Z_]+" | head -12
  adb shell getprop sys.boot_completed >/dev/null 2>&1 || { echo "emulator gone"; break; }
done
adb shell am force-stop host.exp.exponent || true
echo "==ALIVE"; adb shell getprop sys.boot_completed || echo "emulator gone"

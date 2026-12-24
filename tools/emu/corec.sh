# Checkout screen recording (FOCUS=12): records the real app, in real time, from the cart's own
# Proceed to checkout press until the store checkout is shown, twice (first open, then a second
# open after closing it). The cart is filled by the add= link and the button is pressed by the
# co=1 link. It types nothing (no phone number or code) and never presses a pay or order button.
echo "==COREC START"; adb logcat -G 8M || true
link(){ adb shell "am start -a android.intent.action.VIEW -d 'exp://u.expo.dev/$PID/group/$GROUP/--/$1' host.exp.exponent" >/dev/null || true; }
# warm the app on the home screen first, like a shopper who browses before checking out
run warm "/--/?start=home" 1 30
sleep 30
rec(){ name=$1; q=$2
  adb logcat -c || true
  ( adb shell "log -t MSREC start; screenrecord --time-limit 28 --size 540x1110 --bit-rate 1200000 /sdcard/$name.mp4" ) &
  RP=$!; sleep 1
  link "$q"
  wait $RP
  sleep 2
  echo "==COREC LOG $name"; timeout 30 adb logcat -d -v epoch | grep -E "MSREC|\[cotime\]" | head -10
  adb pull /sdcard/$name.mp4 /tmp/$name.mp4 >/dev/null 2>&1 && ls -la /tmp/$name.mp4
  base64 -w 60000 /tmp/$name.mp4 | sed "s/^/==VID $name /"
  echo "==VIDEND $name"; }
rec co1 "?start=cart&add=electric-usb-rechargeable-citrus-juicer&co=1"
adb shell input keyevent KEYCODE_BACK; sleep 25
rec co2 "?start=cart&co=1"
adb shell input keyevent KEYCODE_BACK
adb shell am force-stop host.exp.exponent || true
echo "==ALIVE"; adb shell getprop sys.boot_completed || echo "emulator gone"

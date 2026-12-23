# Bug-fix check (FOCUS=11): where a tap on a product card lands in a category list, and how long
# the checkout takes to open (twice: first open and a second open after closing it). It types
# nothing and never presses a pay or place-order button: the cart is filled by the add= link,
# the cart's own Proceed to checkout is pressed by the co=1 link, and the sheet is closed with Back.
# checkout and the sheet's own Back. A failure here only ends this block; the screens above are saved.
dumpui(){ for i in 1 2 3; do timeout 30 adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1 && timeout 20 adb exec-out cat /sdcard/u.xml > /tmp/u.xml 2>/dev/null && [ -s /tmp/u.xml ] && return 0; sleep 3; done; return 1; }
pick(){ dumpui || return 1; python3 tools/emu/uipick.py /tmp/u.xml "$W" "$H" "$@"; }
tapPick(){ xy=$(pick tap "$1" "$2") || { echo "not found: $1"; return 1; }; adb shell input tap $xy; echo "tapped $1 at $xy"; }
echo "==FIXES START"; adb logcat -G 8M || true
for lc in home-kitchen all; do
  adb logcat -c || true
  run "lc_$lc" "/--/?start=lcol&lc=$lc&probe=1" 1 25
  sleep 8; cap "shots/and_fx_${lc}_after.png"
  echo "==PROBE $lc"; timeout 30 adb logcat -d | grep -o "\[probe\].*" | head -4
done
run cats "/--/?start=cats&probe=1" 1 25; sleep 8; cap shots/and_fx_cats_after.png
echo "==PROBE cats"; timeout 30 adb logcat -d | grep -o "\[probe\].*" | tail -2
cotime(){ adb logcat -c || true
  adb shell am force-stop host.exp.exponent || true; sleep 2
  adb shell "am start -a android.intent.action.VIEW -d 'exp://u.expo.dev/$PID/group/$GROUP/--/?start=cart&add=electric-usb-rechargeable-citrus-juicer&co=1' host.exp.exponent" || true
  sleep 12; cont; sleep 45; cap "shots/and_fx_co_$1.png"
  echo "==COTIME $1"; timeout 30 adb logcat -d | grep -o "\[cotime\].*" | head -8; }
cotime first
# close the sheet with its own Back, then press Proceed to checkout again in the same app session
tapPick '^Back$' native || adb shell input keyevent KEYCODE_BACK; sleep 20; adb logcat -c || true
# the same link again while the app is open (no restart): the cart's own button is pressed again
adb shell "am start -a android.intent.action.VIEW -d 'exp://u.expo.dev/$PID/group/$GROUP/--/?start=cart&co=1' host.exp.exponent" || true
sleep 40; cap shots/and_fx_co_second.png
echo "==COTIME second"; timeout 30 adb logcat -d | grep -o "\[cotime\].*" | head -8
tapPick '^Back$' native || true
adb shell am force-stop host.exp.exponent || true
echo "==ALIVE"; adb shell getprop sys.boot_completed || echo "emulator gone"

#!/bin/bash
# Opens the published update in Expo Go on an Android emulator, takes
# (the link is quoted for the device shell, or "&" cuts it after the first parameter)
# screenshots and prints the app's startup log.
set -u
mkdir -p shots
adb wait-for-device
adb shell settings put global window_animation_scale 0 || true
adb shell settings put global transition_animation_scale 0 || true
adb shell settings put global animator_duration_scale 0 || true
adb shell settings put global hide_error_dialogs 1 || true
echo "installing expo go"
adb install -r -g /tmp/expogo.apk || { echo "install failed"; exit 0; }
adb logcat -c || true
PID=4090caf9-cc3c-4862-a766-e607e544b798
SZ=$(adb shell wm size | grep -o '[0-9]*x[0-9]*' | tail -1); W=${SZ%x*}; H=${SZ#*x}
# Close Expo Go's one-time developer menu introduction (its Continue button)
# Tap only a button that is really there (a blind tap can hit the Videos tab)
tapText(){ timeout 30 adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1 || return 1
  b=$(timeout 20 adb shell cat /sdcard/u.xml | tr '>' '\n' | grep -E "text=\"$1\"" | grep -o 'bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' | head -1 | grep -o '[0-9]*')
  [ -n "$b" ] || return 1; set -- $b; adb shell input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 )); echo "tapped"; }
cont(){ tapText Wait >/dev/null 2>&1 && sleep 2; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1 || true; tapText Wait >/dev/null 2>&1; tapText Continue || { sleep 4; tapText Wait >/dev/null 2>&1; tapText Continue; } || true; sleep 2; timeout 30 adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; if timeout 20 adb shell cat /sdcard/u.xml | grep -q "Toggle performance monitor"; then adb shell input keyevent KEYCODE_BACK; echo "closed dev menu"; fi; }
# A screenshot; if screencap gives nothing, try once more after 5 seconds instead of keeping an empty file.
cap(){ f=$1; timeout 40 adb exec-out screencap -p > "$f"; if [ ! -s "$f" ]; then sleep 5; timeout 40 adb exec-out screencap -p > "$f"; fi
  [ -s "$f" ] || { rm -f -- "$f"; echo "no picture for $f"; return 1; }; }
run(){ name=$1; q=$2
  adb shell am force-stop host.exp.exponent || true; sleep 2
  adb shell "am start -a android.intent.action.VIEW -d 'exp://u.expo.dev/$PID/group/$GROUP$q' host.exp.exponent" || true
  sleep 12; cont
  for i in $(seq 1 ${3:-4}); do sleep ${4:-20}; cap "shots/and_${name}_$i.png"; done; }
if [ "${FOCUS:-}" = 1 ]; then . tools/emu/focus.sh; exit 0; fi
if [ "${FOCUS:-}" = 2 ]; then . tools/emu/catalog.sh; exit 0; fi
if [ "${FOCUS:-}" = 4 ]; then . tools/emu/pdx.sh; exit 0; fi
if [ "${FOCUS:-}" = 5 ]; then . tools/emu/disc.sh; exit 0; fi
if [ "${FOCUS:-}" = 6 ] || [ "${FOCUS:-}" = 7 ]; then . tools/emu/pdesc.sh; exit 0; fi
if [ "${FOCUS:-}" = 8 ]; then . tools/emu/signin.sh; exit 0; fi
if [ "${FOCUS:-}" = 9 ]; then . tools/emu/orders.sh; exit 0; fi
if [ "${FOCUS:-}" = 10 ]; then . tools/emu/account.sh; exit 0; fi
if [ "${FOCUS:-}" = 11 ]; then . tools/emu/fixes.sh; exit 0; fi
if [ "${FOCUS:-}" = 12 ]; then . tools/emu/corec.sh; exit 0; fi
if [ "${FOCUS:-}" = 13 ]; then . tools/emu/cofix.sh; exit 0; fi
if [ "${FOCUS:-}" = 14 ]; then . tools/emu/coprice.sh; exit 0; fi
if [ "${FOCUS:-}" = 15 ]; then . tools/emu/coblock.sh; exit 0; fi
if [ "${FOCUS:-}" = 16 ]; then . tools/emu/invoice.sh; exit 0; fi
case "${FOCUS:-}" in 3*) HIDE="${FOCUS#3}"; . tools/emu/allprobe.sh; exit 0;; esac
run home "" 6 20
echo "==TOP"; timeout 20 adb shell dumpsys activity activities | grep -E "mResumedActivity|topResumedActivity" | head -3
echo "==APP LOG"; timeout 60 adb logcat -d | grep -E "ReactNativeJS|AndroidRuntime|FATAL|Fatal signal|lowmemorykiller|has died|exponent|chromium|cr_" | grep -vE "Choreographer|nativeloader|GraphicsEnvironment|AppLinksHosts|IntentFilter" | tail -120
echo "==LOG start"
timeout 60 adb logcat -d | grep -iE "ReactNativeJS|AndroidRuntime|FATAL|Exception|Error|webview|hermes|OutOfMemory|MountItem|FabricUI|Caused by" | grep -vE "Choreographer|AppHibernation|nativeloader|GraphicsEnvironment" | tail -150
echo "==LOG end"
run p99 "/--/?start=pstore&pv=99" 2 20
run prod "/--/?start=home&ph=electric-usb-rechargeable-citrus-juicer" 3 20
run winter "/--/?start=home&htab=winter" 1 20
echo "==MEM"; timeout 30 adb shell dumpsys meminfo host.exp.exponent | grep -E "TOTAL PSS|TOTAL RSS|Graphics|WebViews" | head -6
sw(){ name=$1; n=$2; for i in $(seq 1 $n); do adb shell input swipe $((W/2)) $((H*78/100)) $((W/2)) $((H*30/100)) 600 || true; sleep 4; cap "shots/and_${name}_s$i.png"; done; }
run all "/--/?start=home&htab=default" 1 20; sw all 3
run xmas "/--/?start=home&htab=christmas" 1 20; sw xmas 2
run winterb "/--/?start=home&htab=winter" 1 20; sw winterb 3
for t in kids electronics car home kitchen cleaning beauty health fashion; do run "cat_$t" "/--/?start=home&htab=$t" 1 22; sw "cat_$t" 2; done
fb(){ adb logcat -c || true; run fbt "$1" 0; sleep 26; echo "==FBT $1"; timeout 30 adb logcat -d | grep -o "FBT|.*" | sort -u | tail -3; }
run pdp "/--/?start=home&ph=electric-usb-rechargeable-citrus-juicer" 1 20; sw pdp 3
# a new shopper's cart is empty: add one juicer through the add= link (it stays saved on the phone)
run cart "/--/?start=cart&add=electric-usb-rechargeable-citrus-juicer" 1 20
run orders "/--/?start=orders" 1 20
run cats "/--/?start=cats" 1 20
adb logcat -c || true; run socks "/--/?start=home&ph=grip-yoga-moisturizing-socks" 1 25; sw socks 4; echo "==FBT socks"; timeout 30 adb logcat -d | grep -o "FBT|.*" | sort -u | tail -3
for h in portable-mini-room-heater-cozy-comfort-anywhere-anytime-2 xank-wireless-earbuds-pro multicolor-plain-lcd-writing-screen-tablet-drawing-board portable-12v-tyre-inflator electric-kettle-silicone-foldable-electric-water-kettle-600-ml hyaluronic-acid-hydrating-lotion unisex-bamboo-charcoal-elastic-warm-knee-sleeves-2 7-in-1-vegetable-chopper 3-in-1-multifunctional-cleaning-brush electric-usb-rechargeable-citrus-juicer portable-air-activated-heating-patches; do fb "/--/?start=home&ph=$h"; done
echo "==DIED"; timeout 30 adb logcat -d | grep -E "exponent.*(app died|has died)" | tail -5
echo "==ALIVE"; adb shell getprop sys.boot_completed || echo "emulator gone"

# Checkout look: with one item in the cart, open the checkout sheet, picture its first
# screen (and its payment choices if they show without entering anything), then close it.
# It types nothing (no phone, email, address or OTP) and never presses a pay or
# place-order button: the cart is filled by the add= link, and the only taps are Proceed to
# checkout and the sheet's own Back. A failure here only ends this block; the screens above are saved.
dumpui(){ for i in 1 2 3; do timeout 30 adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1 && timeout 20 adb exec-out cat /sdcard/u.xml > /tmp/u.xml 2>/dev/null && [ -s /tmp/u.xml ] && return 0; sleep 3; done; return 1; }
pick(){ dumpui || return 1; python3 tools/emu/uipick.py /tmp/u.xml "$W" "$H" "$@"; }
tapPick(){ xy=$(pick tap "$1" "$2") || { echo "not found: $1"; return 1; }; adb shell input tap $xy; echo "tapped $1 at $xy"; }
kbd(){ timeout 20 adb shell dumpsys input_method 2>/dev/null | grep -q "mInputShown=true"; }
CO_OPEN=0
cocheck(){
  # The cart keeps the juicer from the cart screen above; add one more through the same link so
  # the cart is never empty here, even if the saved cart did not survive Expo Go being stopped.
  run co "/--/?start=cart&add=electric-usb-rechargeable-citrus-juicer" 0
  sleep 20
  cap shots/and_co_0cart.png
  # The page's buttons are often missing from Android's accessibility list inside a
  # WebView, so fall back to the Proceed to checkout button's fixed place on the cart screen.
  tapPick '^Proceed to checkout' page || { adb shell input tap $((W*65/100)) $((H*91/100)); echo "tapped Proceed to checkout by position"; }
  sleep 30
  cap shots/and_co_1.png
  pick sheet || { echo "checkout sheet not seen"; return 1; }
  CO_OPEN=1
  if pick pay; then echo "payment choices on the first screen (and_co_1)"; return 0; fi
  # one scroll down the sheet, only while no keyboard is up (a swipe on a keyboard could type)
  if kbd; then echo "keyboard is up: no scroll, nothing typed"; return 0; fi
  adb shell input swipe $((W/2)) $((H*60/100)) $((W/2)) $((H*30/100)) 700; sleep 4
  if pick pay; then cap shots/and_co_2pay.png; else echo "no payment choices without entering details"; fi
}
coclose(){
  [ "$CO_OPEN" = 1 ] || return 0
  tapPick '^Back$' native && sleep 3
  if pick sheet >/dev/null 2>&1; then echo "sheet still open"; else cap shots/and_co_3closed.png; echo "sheet closed"; fi
}
if [ "$(timeout 20 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ]; then
  echo "==CHECKOUT LOOK"; cocheck || echo "checkout look stopped early"; coclose || true
  adb shell am force-stop host.exp.exponent || true
fi
true

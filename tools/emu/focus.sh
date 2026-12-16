# Focused phone check, run first on a fresh emulator (FOCUS=1):
# 1) the product assistant answers its fixed question set on three products;
# 2) the cart opens the checkout screen, pictured as it opens and once loaded.
# It types nothing into the checkout and never presses a pay or place-order button.
dumpui(){ for i in 1 2 3; do timeout 30 adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1 && timeout 20 adb exec-out cat /sdcard/u.xml > /tmp/u.xml 2>/dev/null && [ -s /tmp/u.xml ] && return 0; sleep 3; done; return 1; }
pick(){ dumpui || return 1; python3 tools/emu/uipick.py /tmp/u.xml "$W" "$H" "$@"; }
tapPick(){ xy=$(pick tap "$1" "$2") || { echo "not found: $1"; return 1; }; adb shell input tap $xy; echo "tapped $1 at $xy"; }
swf(){ name=$1; n=$2; for i in $(seq 1 $n); do adb shell input swipe $((W/2)) $((H*75/100)) $((W/2)) $((H*35/100)) 600 || true; sleep 3; cap "shots/and_${name}_s$i.png"; done; }
echo "==FOCUS AI"
# a first start lets Expo Go fetch the update, so the timed steps below start from a loaded app
run warm "" 1 25
# products are opened by tapping them in the cart's gift row (links that fetch a product were unreliable on the test phone)
for spot in 18:teddy 49:perfume 79:couple; do
  x=${spot%%:*}; n=ai_${spot##*:}
  run "$n" "/--/?start=cart&aq=1" 0
  if ! timeout 20 adb shell dumpsys window | grep -q "mCurrentFocus.*exponent"; then echo "Expo Go not in front for $n, starting again"; run "$n" "/--/?start=cart&aq=1" 0; fi
  sleep 10; adb shell input tap $((W*x/100)) $((H*44/100)); echo "tapped product at $x%"
  for i in 0 1 2 3 4 5 6 7 8 9 10 11; do sleep 3; cap "shots/and_${n}_q$i.png"; done
done
echo "==FOCUS CHECKOUT"
echo "==CHECKOUT HOST from the test machine"; curl -s -o /dev/null -m 20 -w "script %{http_code} %{time_total}s\n" https://fastrr-boost-ui.pickrr.com/assets/js/channels/shopify.js || echo "script unreachable"
echo "==CHECKOUT HOST from inside the test phone"
for h in fastrr-boost-ui.pickrr.com pickrr.com maxsmile.in cdn.shopify.com; do echo "ping $h: $(timeout 8 adb shell ping -c 1 -W 3 $h 2>&1 | head -2 | tr '\n' ' ')"; done
adb logcat -c || true
run co "/--/?start=cart" 0
if ! timeout 20 adb shell dumpsys window | grep -q "mCurrentFocus.*exponent"; then echo "Expo Go not in front for co, starting again"; run co "/--/?start=cart" 0; fi
sleep 14
# adds one gift-row product to this test phone's own cart (nothing is ordered)
adb shell input tap $((W*18/100)) $((H*60/100)); echo "tapped Add"
sleep 4; cap shots/and_co_0cart.png
# scroll the cart to its payment choice (pictures only; nothing is pressed)
swf cart 4
tapPick '^Proceed to checkout' page || { adb shell input tap $((W*57/100)) $((H*91/100)); echo "tapped Proceed to checkout by position"; }
for t in 1 1 1 2 2 3 4 6 8 10; do sleep $t; cap "shots/and_co_$SECONDS.png"; done
if pick sheet; then echo "checkout screen seen after the tap"; else
  # the tap did not reach the page's button: press it through the page instead (co=1 clicks the same button)
  echo "checkout screen not seen after the tap; pressing the cart's button through the page"
  run co2 "/--/?start=cart&co=1" 0
  for t in 6 3 3 3 3 3 4 5 6 8 10 12; do sleep $t; cap "shots/and_co2_$SECONDS.png"; done
fi
sleep 15; cap shots/and_co_late.png
pick sheet && echo "checkout screen seen" || echo "checkout screen not seen"
echo "==LOG"; timeout 30 adb logcat -d -s ReactNativeJS:V chromium:V ExpoModulesCore:V | grep -v "^-" | tail -40
echo "==NETERR"; timeout 20 adb logcat -d | grep -iE "pickrr|ERR_|net_error|SSL|certificate" | tail -25
tapPick '^Back$' native && sleep 3 && cap shots/and_co_closed.png
adb shell am force-stop host.exp.exponent || true
echo "==ALIVE"; adb shell getprop sys.boot_completed || echo "emulator gone"

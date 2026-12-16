# Focused phone check, run first on a fresh emulator (FOCUS=1):
# 1) the product assistant answers its fixed question set on three products;
# 2) the cart opens the checkout screen, pictured as it opens and once loaded.
# It types nothing into the checkout and never presses a pay or place-order button.
dumpui(){ for i in 1 2 3; do timeout 30 adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1 && timeout 20 adb exec-out cat /sdcard/u.xml > /tmp/u.xml 2>/dev/null && [ -s /tmp/u.xml ] && return 0; sleep 3; done; return 1; }
pick(){ dumpui || return 1; python3 tools/emu/uipick.py /tmp/u.xml "$W" "$H" "$@"; }
tapPick(){ xy=$(pick tap "$1" "$2") || { echo "not found: $1"; return 1; }; adb shell input tap $xy; echo "tapped $1 at $xy"; }
swf(){ name=$1; n=$2; for i in $(seq 1 $n); do adb shell input swipe $((W/2)) $((H*75/100)) $((W/2)) $((H*35/100)) 600 || true; sleep 3; cap "shots/and_${name}_s$i.png"; done; }
echo "==FOCUS AI"
for h in electric-usb-rechargeable-citrus-juicer xank-wireless-earbuds-pro grip-yoga-moisturizing-socks; do
  n=ai_${h%%-*}
  run "$n" "/--/?start=home&ph=$h&aq=1" 2 16
  swf "$n" 3
done
echo "==FOCUS CHECKOUT"
run co "/--/?start=cart&add=electric-usb-rechargeable-citrus-juicer" 0
sleep 20
cap shots/and_co_0cart.png
tapPick '^Proceed to checkout' page || { adb shell input tap $((W*65/100)) $((H*91/100)); echo "tapped Proceed to checkout by position"; }
for t in 2 4 7 12 20 30; do sleep $t; cap "shots/and_co_t$t.png"; done
pick sheet && echo "checkout screen seen" || echo "checkout screen not seen"
tapPick '^Back$' native && sleep 3 && cap shots/and_co_closed.png
adb shell am force-stop host.exp.exponent || true
echo "==ALIVE"; adb shell getprop sys.boot_completed || echo "emulator gone"

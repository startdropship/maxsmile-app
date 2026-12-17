# Code-from-the-app check (FOCUS=5): adds one product to this test phone's own cart, has the
# app hand the store's existing public test code to the cart, opens the checkout and pictures
# its order summary. Types nothing into the checkout and never presses a pay or order button.
echo "==DISC START"
run warm "" 1 25
adb logcat -c || true
run dc "/--/?start=cart&add=${DISC_ADD:-mosquito-killer-lamp-led}&dcp=1&co=1" 0
for t in 8 4 4 4 4 5 6 8 10 12 14; do sleep $t; cap "shots/and_dc_$SECONDS.png"; done
# scroll inside the checkout to its price summary (pictures only)
for i in 1 2 3; do adb shell input swipe $((W/2)) $((H*75/100)) $((W/2)) $((H*40/100)) 600 || true; sleep 3; cap "shots/and_dc_sum$i.png"; done
echo "==DISC LOG"; timeout 30 adb logcat -d | grep -oE "\[disc\].*|checkout did not load.*" | head -10
adb shell am force-stop host.exp.exponent || true
echo "==ALIVE"; adb shell getprop sys.boot_completed || echo "emulator gone"

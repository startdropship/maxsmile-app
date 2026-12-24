# Checkout fixes check (FOCUS=13): Back closes the checkout; a UPI app link from the checkout is
# handled (on a phone with no UPI app it says so); a checkout that never loads shows the error
# card after 40 seconds. Cart filled by the add= link, button pressed by co=1. Types nothing and
# never presses a pay or order button. cot= test links work only in Expo Go.
echo "==COFIX START"; adb logcat -G 8M || true
link(){ adb shell "am start -a android.intent.action.VIEW -d 'exp://u.expo.dev/$PID/group/$GROUP/--/$1' host.exp.exponent" >/dev/null || true; }
run warm "/--/?start=home" 1 30
sleep 25
echo "==BACK"; adb logcat -c || true
link "?start=cart&add=electric-usb-rechargeable-citrus-juicer&co=1"; sleep 28; cap shots/and_cf_back0_open.png
adb shell input keyevent KEYCODE_BACK; sleep 4; cap shots/and_cf_back1_after.png
timeout 20 adb logcat -d | grep -o "\[cotime\].*" | head -6
echo "==UPI"; adb logcat -c || true; sleep 20
link "?start=cart&co=1&cot=upi"; sleep 30; cap shots/and_cf_upi0.png; sleep 4; cap shots/and_cf_upi1.png
timeout 20 adb logcat -d | grep -o "\[cotime\].*" | head -6
tapText "OK" || tapText "Ok" || true; sleep 2; adb shell input keyevent KEYCODE_BACK; sleep 3; cap shots/and_cf_upi2_closed.png
echo "==STALL"; adb logcat -c || true; sleep 20
link "?start=cart&co=1&cot=stall"; sleep 20; cap shots/and_cf_stall0_20s.png; sleep 30; cap shots/and_cf_stall1_50s.png
timeout 20 adb logcat -d | grep -o "\[cotime\].*" | head -6
adb shell input keyevent KEYCODE_BACK; sleep 3; cap shots/and_cf_stall2_closed.png
adb shell am force-stop host.exp.exponent || true
echo "==ALIVE"; adb shell getprop sys.boot_completed || echo "emulator gone"

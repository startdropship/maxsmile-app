# Sign-in screens check (FOCUS=8): opens My Orders with the phone-check sign-in that sends
# nothing (Expo Go only), pictures the sheet as it opens, types a number, moves to the code
# step, types a wrong code (111111), then a right one. Animations are left on for this check.
adb shell settings put global window_animation_scale 1 || true
adb shell settings put global transition_animation_scale 1 || true
adb shell settings put global animator_duration_scale 1 || true
tapEdit(){ timeout 30 adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1 || return 1
  b=$(timeout 20 adb shell cat /sdcard/u.xml | tr '>' '\n' | grep 'class="android.widget.EditText"' | grep -o 'bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' | head -1 | grep -o '[0-9]*')
  [ -n "$b" ] || { echo "no field"; return 1; }; set -- $b; adb shell input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 )); echo "tapped field"; }
burst(){ for i in $(seq 1 $2); do cap "shots/and_si_$1_$i.png"; done; }
echo "==SIGNIN START"
adb shell am force-stop host.exp.exponent || true; sleep 2
adb shell "am start -a android.intent.action.VIEW -d 'exp://u.expo.dev/$PID/group/$GROUP/--/?sid=phone' host.exp.exponent" || true
sleep 12; cont; sleep 3
# the dev menu's Back press can also close the sheet, so the link is sent once more with the app open
adb shell "am start -a android.intent.action.VIEW -d 'exp://u.expo.dev/$PID/group/$GROUP/--/?sid=phone' host.exp.exponent" || true
sleep 1
burst open 4; sleep 2; cap shots/and_si_phone.png
tapText "Continue with Google" || echo "no google button"; sleep 8; cap shots/and_si_google.png; sleep 4; cap shots/and_si_google2.png
echo "==GOOGLE LOG"; timeout 20 adb logcat -d | grep -iE "ReactNativeJS|CustomTabs|google" | tail -12
adb shell input keyevent KEYCODE_BACK; sleep 3; cap shots/and_si_googleback.png
tapEdit; sleep 1; adb shell input text 9876543210; sleep 1; adb shell input keyevent KEYCODE_BACK; sleep 1; cap shots/and_si_typed.png
tapText "Get code on WhatsApp" || echo "no send button"
burst slide 4; sleep 2; cap shots/and_si_code.png
tapEdit; sleep 1; adb shell input text 111; sleep 1; cap shots/and_si_three.png
adb shell input text 111; burst wrong 3; sleep 2; cap shots/and_si_wrongafter.png
tapEdit; adb shell input text 482913; burst right 3; sleep 2; cap shots/and_si_right.png
# Email way: reopen, switch to the Email tab, type an address, send, wrong then right code.
adb shell am force-stop host.exp.exponent || true; sleep 2
adb shell "am start -a android.intent.action.VIEW -d 'exp://u.expo.dev/$PID/group/$GROUP/--/?sid=phone' host.exp.exponent" || true
sleep 12; cont; sleep 3
# the dev menu's Back press can also close the sheet, so the link is sent once more with the app open
adb shell "am start -a android.intent.action.VIEW -d 'exp://u.expo.dev/$PID/group/$GROUP/--/?sid=phone' host.exp.exponent" || true
sleep 1; cap shots/and_si_m0.png
tapText "Email" || echo "no email tab"; burst tab 3; sleep 1; cap shots/and_si_mail.png
tapEdit; sleep 1; adb shell input text "akshay.test@example.com"; sleep 1; adb shell input keyevent KEYCODE_BACK; sleep 1; cap shots/and_si_mailtyped.png
tapText "Email me a code" || echo "no email send button"
burst mslide 3; sleep 2; cap shots/and_si_mcode.png
tapEdit; sleep 1; adb shell input text 111111; burst mwrong 2; sleep 2; cap shots/and_si_mwrong.png
tapEdit; adb shell input text 482913; sleep 3; cap shots/and_si_mright.png
echo "==SIGNIN LOG"; timeout 30 adb logcat -d | grep -iE "ReactNativeJS.*(error|warn)|signin" | tail -15
adb shell am force-stop host.exp.exponent || true
echo "==ALIVE"; adb shell getprop sys.boot_completed || echo "emulator gone"

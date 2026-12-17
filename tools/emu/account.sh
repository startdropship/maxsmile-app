# Account check (FOCUS=10): sample profile, addresses, points and orders (Expo Go only, never the
# store build; nothing is sent or saved). Pictures the Orders tab while signed in, the account
# page, Log out's confirm prompt, points, saved addresses and the add form, the support chat up to
# a ready ticket, the shop page's points screen, and the app after Log out.
echo "==ACCOUNT START"; adb logcat -G 8M || true
openAcc(){ adb shell am force-stop host.exp.exponent || true; sleep 2
  adb shell "am start -a android.intent.action.VIEW -d 'exp://u.expo.dev/$PID/group/$GROUP/--/?acc=$1' host.exp.exponent" || true
  sleep 12; cont; sleep 3
  adb shell "am start -a android.intent.action.VIEW -d 'exp://u.expo.dev/$PID/group/$GROUP/--/?acc=$1' host.exp.exponent" || true
  sleep 8; echo "== after $1"; }
swipeUp(){ adb shell input swipe $((W/2)) $((H*3/4)) $((W/2)) $((H/4)) 400; sleep 2; }
openAcc tab; cap shots/and_ac_tab.png; swipeUp; cap shots/and_ac_tab2.png
openAcc wpts; cap shots/and_ac_wpts.png
openAcc home; cap shots/and_ac_home.png; swipeUp; cap shots/and_ac_home2.png
tapText "Log out" && { sleep 2; cap shots/and_ac_logoutask.png; tapText "Cancel" || tapText "CANCEL"; sleep 2; } || echo "no log out button"
openAcc points; cap shots/and_ac_points.png; swipeUp; cap shots/and_ac_points2.png
openAcc addresses; cap shots/and_ac_addr.png
tapText "Add a new address" && { sleep 3; cap shots/and_ac_addrform.png; swipeUp; cap shots/and_ac_addrform2.png; } || echo "no add button"
openAcc support; cap shots/and_ac_sup1.png
tapText "An issue with an order" && { sleep 3; cap shots/and_ac_sup2.png; } || echo "no order choice"
tapText "Order #MS160214[^\"]*" && { sleep 3; cap shots/and_ac_sup3.png; } || echo "no order card"
tapText "Item arrived damaged" && { sleep 3; cap shots/and_ac_sup4.png; } || echo "no issue chip"
tapText "Type your message" || echo "no message box"; sleep 1; adb shell input text "The%sglass%scover%sarrived%scracked"; sleep 2; cap shots/and_ac_sup5.png
tapText "Send" && { sleep 5; cap shots/and_ac_sup6.png; } || echo "no send button"
openAcc supporto; cap shots/and_ac_supo.png
openAcc home; swipeUp
tapText "Log out" && { sleep 2; tapText "Log out" || tapText "LOG OUT"; sleep 5; cap shots/and_ac_after.png; } || echo "no log out button"
echo "==ACCOUNT LOG"; timeout 30 adb logcat -d | grep -E "ReactNativeJS.*(Error|error|Warn)" | grep -v catalog | tail -30
adb shell am force-stop host.exp.exponent || true
echo "==ALIVE"; adb shell getprop sys.boot_completed || echo "emulator gone"

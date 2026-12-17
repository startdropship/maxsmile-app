# Product videos and A+ check (FOCUS=4): opens a product that has videos in the store,
# pictures its page top to bottom, taps the gallery video to see it play inside the app,
# then opens a product with no videos or A+ images and pictures the whole page. Reads only.
swp(){ name=$1; n=$2; for i in $(seq 1 $n); do adb shell input swipe $((W/2)) $((H*78/100)) $((W/2)) $((H*30/100)) 600 || true; sleep 3; cap "shots/and_${name}_s$i.png"; done; }
echo "==PDX START"
adb logcat -c || true
run warm "" 1 25
for h in ${PDX_WITH:-mosquito-killer-lamp-led}; do
  n=v_$(echo "$h" | cut -c1-14)
  run "$n" "/--/?start=home&ph=$h" 0
  sleep 14; for i in 0 1 2; do sleep 8; cap "shots/and_${n}_top$i.png"; done
  # the first gallery slide is the video when the product has one: tap the middle of the photo area
  adb shell input tap $((W/2)) $((H*30/100)); echo "tapped gallery video"
  for i in 0 1 2 3; do sleep 4; cap "shots/and_${n}_play$i.png"; done
  adb shell input keyevent KEYCODE_BACK; sleep 4
  run "${n}b" "/--/?start=home&ph=$h" 0; sleep 14
  swp "$n" 10
done
for h in ${PDX_NONE:-teeth-denture-teeth}; do
  n=n_$(echo "$h" | cut -c1-14)
  run "$n" "/--/?start=home&ph=$h" 0; sleep 14; cap "shots/and_${n}_top.png"
  swp "$n" 10
done
echo "==PDX LOG"; timeout 30 adb logcat -d | grep -o "\[pdx\].*" | head -20
adb shell am force-stop host.exp.exponent || true
echo "==ALIVE"; adb shell getprop sys.boot_completed || echo "emulator gone"

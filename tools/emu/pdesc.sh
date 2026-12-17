# Product description check (FOCUS=6 or 7): opens 16 live products each, from many categories
# (long, short and plain-text descriptions), and pictures the page from the price down past
# "Why buy this", "Specifications" and "Product description". Reads only.
swp(){ name=$1; n=$2; for i in $(seq 1 $n); do adb shell input swipe $((W/2)) $((H*80/100)) $((W/2)) $((H*28/100)) 600 || true; sleep 2; [ $i -ge 2 ] && cap "shots/and_${name}_s$i.png"; done; }
if [ "${FOCUS:-}" = 6 ]; then LIST="6-in-1-electric-hair-trimmer led-uv-light-nail-polish-dryer mens-black-korean-style-sneakers leo-upgraded-folding-stool-lightweight bubble-gun-blower-maker 46-in-1-set-opening-repair-tools power-saver anti-greying-hair-serum fidato-mens-half-sleeves-polo-neck-t-shirt-4ppt11-pack-of-4 womens-waist-trainer-corset-for-everyday-wear-steel-boned-tummy-control-body-shaper-with-adjustable-hooks-and-belt hose-pipe plane-matty-solid-half-sleeves-mens-polo-neck-t-shirt-pack-of-5 reusable-magic-water-quick-dry-book-water-coloring-book shoe-rack-stand-6-layer-steel-tube-and-plastic-dustproof-damp-proof-portable-collapsible-shoe-rack-stand6-shelves turmeric-dark-spot-corrector-serum womens-cotton-blend-hoodies"; else LIST="knee-sleeves-1-pair lunch-box-with-3-compartments sports-knee-bandage-1-pc lotus-seeds flexvest electric-mini-eyelash-curler car-dashboard-cruise digital-lcd-display-weighing-scale-black sit-up-assistant-device smart-foldable-shoe-rack poly-matte-solid-half-sleeves-mens-polo-t-shirt-pack-of-4 stretchable-joint-hip-belt fridge-storage-container-jar-set all-purpose-floor-cleaner flameless-electric-cooking-stove pack-of-2-led-gear-lights"; fi
echo "==PDESC START"
adb logcat -c || true
run warm "" 1 25
j=0
for h in $LIST; do
  j=$((j+1)); n=d$(printf %02d $j)_$(echo "$h" | cut -c1-16)
  run "$n" "/--/?start=home&ph=$h" 0
  sleep 16; cap "shots/and_${n}_top.png"
  swp "$n" 8
done
echo "==PDESC LOG"; timeout 30 adb logcat -d | grep -o "\[pdx\].*" | head -40
adb shell am force-stop host.exp.exponent || true
echo "==ALIVE"; adb shell getprop sys.boot_completed || echo "emulator gone"

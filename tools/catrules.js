/* ---- catalogue rules: one product grouping for Frequently bought together, seasonal pages and category pages ----
   Shared with the website: handoff/catalog-rules/catalog-rules.js holds the same rules. */
const CR_CLS=[
 ['storage',/\b(storage bag|storage box|under-bed|underbed|organi[sz]er|vacuum bag|compression bag)\b/],
 ['stationery',/\b(thermal paper|marking pen|thermal printer|instant printer)\b/],
 ['grooming',/\b(wax warmer|wax heater|wax & oil|wax and oil|waxing|hair removal)\b/],
 ['heater',/\b(room heater|charcoal heater|angithi|angeethi|blower heater|fan heater|oil heater|halogen heater|heat convector|mini heater|portable heater|electric heater|heater)\b/],
 ['hotbag',/\b(hot bag|heat bag|heat therapy|foot heating|heating pain|hot water bags?|hot water bottles?|heating pads?|heat pads?|heating patch(es)?|heat patch(es)?|self[- ]heating|self[- ]warming|warming patch(es)?|hand warmers?|heating belts?|electric warmers?|heating insoles?)\b/],
 ['hotcook',/\b(kettles?|electric stove|coil stove|cooking stove|stoves?|hot plate|induction|cooking pot|electric cooker|rice cooker|egg boiler|immersion rod|water heater|instant geyser|geyser|heat diffuser|electric lunch box|tandoor|sandwich maker|waffle maker|soup)\b/],
 ['blanket',/\b(blankets?|quilts?|comforter|rajai|razai|dohar|bed warmer|electric blanket)\b/],
 ['thermal',/\b(thermal|woolen|woollen|wool|fleece|muffler|beanie|balaclava|neck warmers?|ear muff|earmuff|winter cap|winter jacket|sweater|hoodie|jacket|pantyhose)\b/],
 ['kneewarm',/\b(knee warmers?|warming knee braces?|knee braces?|knee caps?|knee sleeves?|knee supports?|knee pads?|elbow pads?|joint warmers?|ankle supports?|leg warmers?)\b/],
 ['socks',/\b(socks?|heel socks?|toe socks?|stocking)\b/],
 ['footcare',/\b(foot creams?|crack heels?|cracked heels?|heel balms?|heel creams?|heel repair|foot file|pumice|callus|foot scrub|foot mask|foot peel|foot spa|foot massager|foot care|heel protector|heel pad)\b/],
 ['lipcare',/\b(lip balms?|lip care|lip therapy|lip masks?|lip scrubs?|lip oils?)\b/],
 ['skincare',/\b(moisturi[sz]er|moisturi[sz]ing|lotion|body butter|cold cream|body cream|face cream|skin cream|petroleum jelly|serum|face wash|face mask|peel[- ]off|sunscreen|toner|cleanser|skin care|skincare|firming cream)\b/],
 ['haircare',/\b(hair oil|shampoo|conditioner|hair mask|hair serum|hair dryer|hair straightener|straightener|curler|hair brush|comb|hair growth)\b/],
 ['grooming',/\b(trimmer|shaver|razor|beard|epilator|nose hair|ear wax|grooming|nail clipper|manicure|pedicure)\b/],
 ['oral',/\b(toothbrush|toothpaste|teeth|tooth|dental|oral|mouth|tongue cleaner|whitening)\b/],
 ['health',/\b(massager|massage|pain relief|acupressure|posture|back support|neck support|cervical|pillow|nebuli[sz]er|bp monitor|thermometer|oximeter|weighing scale|hot cold pack|knee brace|orthopedic|therapy)\b/],
 ['fitness',/\b(yoga|gym|dumbbell|resistance band|skipping|exercise|workout|fitness|abs|push ?up|track ?suit|track pants)\b/],
 ['car',/\b(car|cars|vehicle|tyre|tire|windshield|wiper|dashboard|steering|car seat|dash cam|bike|motorcycle|scooter|helmet)\b/],
 ['phone',/\b(earbuds?|earphones?|headphones?|neckband|bluetooth|speaker|charger|charging|cable|power ?bank|phone|mobile|selfie|tripod|smart ?watch|smartwatch|usb|adapter|airpods)\b/],
 ['torch',/\b(torch|torches|flashlights?|headlamps?|head lamps?|lanterns?|search ?lights?)\b/],
 ['festive',/\b(diyas?|candles?|rangoli|puja|pooja|toran|diwali|deepawali|akhand jyoti)\b/],
 ['lights',/\b(led|lamp|night light|string light|fairy light|lights|light|projector|lantern|torch|flashlight|candle|diya)\b/],
 ['xmasdecor',/\b(christmas|xmas|santa|snowman|reindeer|ornament|garland|wreath|tinsel)\b/],
 ['kids',/\b(drones?|rc cars?|remote control (?:car|toy|helicopter)|kids?|child|children|toy|toys|puzzle|plush|teddy|doll|lego|blocks|rubik|slime|crayon|drawing|writing (?:tablet|board|pad)|lcd writing|colou?ring|baby|toddler|infant|feeding bottle|diaper|school)\b/],
 ['kitchen',/\b(kitchen|chopper|knife|knives|peeler|grater|slicer|cutter|spatula|ladle|spoon|pan|tawa|kadai|cookware|container|lunch box|bottle|jar|juicer|blender|mixer|grinder|whisk|strainer|oil|spice|masala|dispenser|tray|mould|mold|baking)\b/],
 ['cleaning',/\b(clean|cleaning|cleaner|mop|broom|duster|scrub|scrubber|sponge|brush|wipes?|stain|drain|detergent|lint|vacuum|dustbin|garbage|pest|mosquito|cockroach)\b/],
 ['bathroom',/\b(bath|bathroom|shower|towel|soap|toilet|washroom|basin|tap|faucet|commode)\b/],
 ['storage',/\b(organi[sz]er|storage|rack|shelf|hanger|hook|basket|box|bag|pouch|holder|stand|drawer|closet|wardrobe)\b/],
 ['home',/\b(home|decor|curtain|bedsheet|cushion|carpet|rug|mat|wall|sticker|clock|vase|plant|artificial|frame|door|window|furniture)\b/],
 ['garden',/\b(garden|seeds?|planter|pot|watering|hose|sprinkler|grass|soil|fertili[sz]er|gardening)\b/],
 ['pets',/\b(pet|pets|dog|cat|puppy|kitten|leash|collar|pet bed|aquarium|fish)\b/],
 ['fashion',/\b(watch|bracelet|necklace|earring|ring|jewel|jewellery|jewelry|pendant|anklet|wallet|belt|sunglasses|cap|shoe|shoes|slipper|slippers|sandal|flip flops|kurti|saree|shirt|t-shirt|tshirt|dress|leggings|bra|panties|underwear|innerwear|shapewear|tucker)\b/],
 ['perfume',/\b(perfume|deodorant|deo|fragrance|attar|body mist|scent)\b/],
 ['makeup',/\b(lipstick|makeup|make-up|kajal|eyeliner|mascara|foundation|concealer|nail polish|nail paint|blush|compact|primer|makeup brush|beauty blender)\b/],
 ['tools',/\b(tool|tools|drill|screwdriver|wrench|plier|tape|glue|sealant|adhesive|measuring|spanner|hammer|saw|repair|insulation|wd-?40)\b/],
 ['stationery',/\b(pen|pencil|notebook|diary|stationery|marker|highlighter|eraser|sharpener|calculator)\b/],
];
const CR_NAME={heater:'Room heaters',hotbag:'Hot water bags and heat pads',hotcook:'Kettles and hot cooking',blanket:'Blankets and quilts',thermal:'Thermal and warm wear',kneewarm:'Knee and joint warmers',socks:'Socks',footcare:'Foot care',lipcare:'Lip care',skincare:'Skin care',haircare:'Hair care',grooming:'Grooming',oral:'Oral care',health:'Health and pain relief',fitness:'Fitness',car:'Car and bike',phone:'Mobile and gadgets',torch:'Torches and lanterns',festive:'Diyas and festive',lights:'Lights',xmasdecor:'Christmas decor',kids:'Kids and toys',kitchen:'Kitchen',cleaning:'Cleaning',bathroom:'Bathroom',storage:'Storage',home:'Home and decor',garden:'Garden',pets:'Pets',fashion:'Fashion and accessories',perfume:'Perfume',makeup:'Makeup',tools:'Tools and repair',stationery:'Stationery'};
/* what someone buys together with each kind of product, best match first */
const CR_COMP={
 heater:['hotbag','blanket','thermal','hotcook','kneewarm'],hotbag:['kneewarm','heater','thermal','health','socks'],hotcook:['kitchen','hotcook','heater'],
 blanket:['heater','hotbag','thermal','socks'],thermal:['socks','kneewarm','hotbag','lipcare','thermal'],kneewarm:['hotbag','health','socks','thermal'],
 socks:['footcare','skincare','lipcare','kneewarm','thermal','socks'],footcare:['socks','skincare','lipcare','footcare'],lipcare:['skincare','footcare','makeup','lipcare'],
 skincare:['lipcare','footcare','skincare','haircare','makeup'],haircare:['haircare','grooming','skincare'],grooming:['grooming','haircare','perfume','oral'],oral:['oral','grooming','skincare'],
 health:['health','kneewarm','hotbag','fitness'],fitness:['fitness','health','socks'],car:['car','phone','cleaning'],phone:['phone'],torch:['torch','tools','car'],festive:['festive','xmasdecor','lights'],lights:['lights','xmasdecor'],
 xmasdecor:['xmasdecor','lights','festive'],kids:['kids','stationery'],kitchen:['kitchen','storage','cleaning'],cleaning:['cleaning','bathroom','storage'],
 bathroom:['bathroom','cleaning','storage'],storage:['storage','home','cleaning'],home:['home','storage'],garden:['garden','tools'],pets:['pets','cleaning'],
 fashion:['fashion','perfume','makeup'],perfume:['perfume','grooming','fashion'],makeup:['makeup','skincare','lipcare'],tools:['tools','cleaning','car'],stationery:['stationery','kids'],
};
/* search words used to fetch more of a group from the store's own search */
const CR_Q={heater:['room heater','charcoal heater','heater','blower heater','fan heater','angithi','mini heater'],hotbag:['hot water bag','heating pad','heating patches','hand warmer','self heating','heating belt'],
 hotcook:['electric kettle','kettle','electric stove','coil stove','hot plate','cooking pot','water heater','geyser','immersion rod','induction'],blanket:['blanket','quilt'],thermal:['thermal','woolen','fleece','neck warmer','winter cap','muffler','gloves','sweater','jacket'],
 kneewarm:['knee warmer','knee sleeves','knee cap'],socks:['socks','heel socks','winter socks','moisturizing socks','woolen socks'],footcare:['foot cream','crack heel','foot file','heel pad'],lipcare:['lip balm','lip care','lip therapy'],
 skincare:['moisturizer','body lotion','face cream','serum'],haircare:['hair oil','hair brush','hair dryer'],grooming:['trimmer','shaver'],oral:['toothbrush','teeth whitening'],
 health:['massager','pain relief','posture corrector'],fitness:['yoga','resistance band','gym'],car:['car accessories','car','tyre inflator','bike'],phone:['earbuds','charger','power bank','bluetooth speaker'],
 torch:['torch','flashlight','lantern'],festive:['diya','candle','rangoli'],lights:['led light','lamp','string lights'],xmasdecor:['christmas','santa','christmas tree'],kids:['kids toy','toys','puzzle','baby'],kitchen:['kitchen','chopper','juicer','container'],
 cleaning:['cleaning brush','mop','cleaner'],bathroom:['bathroom','shower','towel'],storage:['organizer','storage box','rack'],home:['home decor','curtain','wall sticker'],
 garden:['garden','seeds','planter'],pets:['pet','dog'],fashion:['watch','jewellery','wallet'],perfume:['perfume'],makeup:['makeup','lipstick'],tools:['tool kit','glue','tape'],stationery:['pen','notebook']};
const CR_SEASON={winter:['heater','hotbag','hotcook','blanket','thermal','kneewarm','socks','footcare','lipcare']};
const crText=x=>(' '+[x.n||x.title||'',x.ty||x.product_type||x.type||'',(Array.isArray(x.tg||x.tags)?(x.tg||x.tags).join(' '):String(x.tg||x.tags||''))].join(' | ')+' ').toLowerCase().replace(/[_]+/g,' ');
const crClassT=t=>{for(const [id,re] of CR_CLS)if(re.test(t))return id;return 'other'};
/* title wins over type and tags, so a "Bamboo charcoal knee sleeve" is a knee warmer, not a heater */
const crClass=x=>{if(x&&x.cl)return x.cl;const n=' '+String(x.n||x.title||'').toLowerCase()+' ';let c=crClassT(n);if(c==='other')c=crClassT(crText(x));if(x&&typeof x==='object')x.cl=c;return c};
const crInStock=k=>P[k]&&!P[k].oos;
const crNorm=s=>String(s||'').toLowerCase().replace(/\(.*?\)|pack of \d+|set of \d+|\d+\s*(pcs|pc|pair|pairs|ml|gm|g)\b/g,'').replace(/[^a-z]+/g,' ').trim().split(' ').slice(0,4).join(' ');
/* turn a search or recommendation result into the products.json shape the app already reads */
const crAdapt=p=>{const cents=v=>v==null||v===''?null:typeof v==='number'?v/100:+String(v).replace(/[^\d.]/g,'');
 const vs=(p.variants||[]).map(v=>({id:v.id,price:cents(v.price),compare_at_price:cents(v.compare_at_price),available:v.available!==false}));
 const imgs=(p.images&&p.images.length?p.images.map(i=>typeof i==='string'?{src:i}:{src:i.src||i.url}):[{src:p.featured_image&&(p.featured_image.url||p.featured_image)||p.image}]).filter(i=>i.src).map(i=>({src:/^\/\//.test(i.src)?'https:'+i.src:i.src}));
 return {id:p.id,title:p.title,handle:p.handle,product_type:p.type||p.product_type||'',tags:p.tags||[],body_html:'',images:imgs,
  variants:vs.length?vs:[{id:p.variant_id||p.id,price:cents(p.price),compare_at_price:cents(p.compare_at_price_max||p.compare_at_price),available:p.available!==false}]}};
const CRQC={};
/* search queue: at most 3 requests at once, retry a refused or failed request with a pause, and never keep a failure */
let CRQN=0;const CRQW=[];const crQ=f=>new Promise(res=>{const go=()=>{CRQN++;f().then(res,()=>res(null)).finally(()=>{CRQN--;const n=CRQW.shift();if(n)n()})};CRQN<3?go():CRQW.push(go)});
const crFetch=(q,tries)=>crQ(()=>fetch('/search/suggest.json?q='+encodeURIComponent(q)+'&resources[type]=product&resources[limit]=10&resources[options][unavailable_products]=hide',{credentials:'omit'}).then(r=>{if(!r.ok)throw r.status;return r.json()})).then(d=>{if(d)return ((d.resources||{}).results||{}).products||[];if(tries<3)return new Promise(w=>setTimeout(w,700*(tries+1))).then(()=>crFetch(q,tries+1));return null});
const crSearch=q=>CRQC[q]||(CRQC[q]=crFetch(q,0).then(a=>{if(!a){delete CRQC[q];return []}return a}));
/* products of one group, from the store's own search, filtered to that group */
/* group spec: class[|class]~word,word@maxprice^ (^ = best sellers first) */
const crSpec=sp=>{const m=/^([^~@^]+)(?:~([^@^]*))?(?:@(\d+))?(\^)?$/.exec(sp)||[];const cls=(m[1]||sp).split('|');return {cls,ws:m[2]?m[2].split(','):[].concat(...cls.map(c=>CR_Q[c]||[])),ex:!!m[2],mx:m[3]?+m[3]:0,bs:!!m[4]}};
const crGroup=(cl,max)=>{const sp=crSpec(cl);const inC=x=>sp.cls.includes(crClass(x));
 /* the live catalogue already loaded answers first: matching class and, when the tile names words, one of those words in the title */
 const wre=sp.ex?new RegExp('\\b('+sp.ws.map(w=>w.trim().replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).filter(Boolean).join('|')+')','i'):null;
 const loc=()=>{const o=[];for(const k of Object.keys(P)){const x=P[k];if(!x||x.oos||!x.live||!x.u)continue;if(sp.mx&&x.p>sp.mx)continue;if(!inC(x))continue;if(wre&&!wre.test(x.n))continue;o.push(k)}return o};
 const need=6,L0=loc();if(L0.length>=need&&!sp.bs)return Promise.resolve(L0.sort((a,b)=>off(b)-off(a)).slice(0,max||60));
 const bsP=sp.bs&&typeof liveGet==='function'?liveGet(SC.bestsellers||'best-seller',250).then(ks=>(ks||[]).filter(k=>P[k]&&!P[k].oos&&inC(P[k])&&(!sp.mx||P[k].p<=sp.mx))).catch(()=>[]):Promise.resolve([]);
 return Promise.all([bsP,Promise.all(sp.ws.map(crSearch))]).then(([top,a])=>{const seen=new Set(top),out=top.slice();[].concat(...a).forEach(p=>{if(!p||seen.has(p.id))return;seen.add(p.id);const q=crAdapt(p);if(p.available===false)return;
 if(!inC({title:q.title,product_type:q.product_type,tags:q.tags}))return;const k=liveReg(q,'');if(k&&!P[k].oos&&!seen.has(k)&&(!sp.mx||P[k].p<=sp.mx)){seen.add(k);out.push(k)}});
 /* top up from the live catalogue already loaded, so a slow or refused search never leaves a group empty */
 const lim=max||60;if(out.length<lim){for(const k of loc()){if(out.length>=lim)break;if(seen.has(k))continue;seen.add(k);out.push(k)}}
 return out.slice(0,lim)})};
/* Frequently bought together: Shopify's own complementary picks first, then matching groups; never an unrelated product */
const FBTC={},FBTP={};
const crRank=(k,ks)=>{const a=P[k],ca=crClass(a),comp=CR_COMP[ca]||[ca],seen=new Set([crNorm(a.n)]);
 return ks.filter(j=>j!==k&&crInStock(j)).map(j=>{const b=P[j],cb=crClass(b),ix=comp.indexOf(cb);if(ix<0)return null;const nm=crNorm(b.n);
  const band=b.p<=Math.max(a.p*1.25,a.p+300)&&b.p>=Math.min(99,a.p*.15);if(!band)return null;
  const off=b.m>b.p?(b.m-b.p)/b.m:0;return {j,nm,s:(comp.length-ix)*10+(cb===ca?-4:0)+off*6+(b.p<=a.p?3:0)}}).filter(Boolean)
  .sort((x,y)=>y.s-x.s).filter(x=>{if(seen.has(x.nm))return false;seen.add(x.nm);return true}).map(x=>x.j)};
const fbtPick=k=>{if(FBTC[k])return FBTC[k];const a=P[k];if(!a)return [];const ca=crClass(a);if(ca==='other'){FBTC[k]=[];return []}
 const now=crRank(k,Object.keys(P)).slice(0,2);
 if(!FBTP[k]){const comp=(CR_COMP[ca]||[ca]).slice(0,3);const id=String(k).replace(/^s/,'');
  const rec=a.live?fetch('/recommendations/products.json?product_id='+id+'&limit=8&intent=complementary',{credentials:'omit'}).then(r=>r.ok?r.json():{}).then(d=>(d.products||[]).map(p=>liveReg(crAdapt(p),'')).filter(Boolean)).catch(()=>[]):Promise.resolve([]);
  FBTP[k]=Promise.all([rec].concat(comp.map(c=>crGroup(c,30)))).then(a2=>{const r=crRank(k,[].concat(...a2,Object.keys(P))).slice(0,2);FBTC[k]=r;try{console.log('FBT|'+a.n+'|'+ca+'|'+r.map(j=>P[j].n+' ['+crClass(P[j])+', '+P[j].p+']').join(' ; '))}catch(e){}
   if(S.scr==='prod'&&S.prod===k&&r.join()!==now.join()){try{render(false)}catch(e){}}return r})}
 return now};
window.__CR={crClass,crGroup,fbtPick,CR_NAME,CR_SEASON,crSearch,crAdapt,live:(h,n)=>live(h,[],n),LIVE:()=>LIVE,reg:q=>liveReg(q,"")};

/**
 * Delivery estimate: the same rules as the PIN checker on maxsmile.in
 * (theme block _maxsmile-purchase.liquid, <maxsmile-delivery>).
 * The live app asks api.postalpincode.in for the district and state, exactly like the site.
 * Preview mode (no network) uses the small offline table below.
 */
export const EDD_TEXT = {
  heading: 'When will it arrive?',
  prepaid: 'Prepaid orders ship the next working day.',
  invalid: 'Please enter a valid Indian PIN code.',
  unavailable: 'We could not check this PIN code right now. Please try again.',
  loading: 'Checking your delivery estimate…',
  note: 'COD orders need extra time for verification. Estimates count Monday–Saturday; holidays may affect arrival.',
};

const LOCAL = ['360001', '360002', '360003', '360004', '360005', '360006', '360007'];
const FAST = ['delhi', 'new delhi', 'central delhi', 'north delhi', 'south delhi', 'east delhi', 'west delhi', 'north east delhi', 'north west delhi', 'south west delhi', 'south east delhi', 'shahdara', 'mumbai', 'mumbai suburban', 'bangalore', 'bengaluru', 'bangalore urban', 'bengaluru urban'];
const DAYS = { A: 3, B: 4, D: 5, E: 6 } as const;
const FAR = /assam|arunachal|manipur|meghalaya|mizoram|nagaland|tripura|sikkim|jammu|kashmir|ladakh|himachal|kerala/i;

export const isValidPin = (pin: string) => /^[1-9][0-9]{5}$/.test(pin);

export type Place = { district: string; state: string };

const OFFLINE3: Record<string, [string, string]> = {"110": ["South Delhi", "Delhi"], "171": ["Shimla", "Himachal Pradesh"], "190": ["Srinagar", "Jammu and Kashmir"], "226": ["Lucknow", "Uttar Pradesh"], "302": ["Jaipur", "Rajasthan"], "360": ["Rajkot", "Gujarat"], "380": ["Ahmedabad", "Gujarat"], "390": ["Vadodara", "Gujarat"], "395": ["Surat", "Gujarat"], "400": ["Mumbai", "Maharashtra"], "411": ["Pune", "Maharashtra"], "500": ["Hyderabad", "Telangana"], "560": ["Bengaluru", "Karnataka"], "600": ["Chennai", "Tamil Nadu"], "682": ["Ernakulam", "Kerala"], "700": ["Kolkata", "West Bengal"], "781": ["Kamrup", "Assam"]};
const OFFLINE2: [number, number, string][] = [[11, 11, "Delhi"], [12, 13, "Haryana"], [14, 16, "Punjab"], [17, 17, "Himachal Pradesh"], [18, 19, "Jammu and Kashmir"], [20, 28, "Uttar Pradesh"], [30, 34, "Rajasthan"], [36, 39, "Gujarat"], [40, 44, "Maharashtra"], [45, 48, "Madhya Pradesh"], [49, 49, "Chhattisgarh"], [50, 50, "Telangana"], [51, 53, "Andhra Pradesh"], [56, 59, "Karnataka"], [60, 64, "Tamil Nadu"], [67, 69, "Kerala"], [70, 74, "West Bengal"], [75, 77, "Odisha"], [78, 78, "Assam"], [79, 79, "Arunachal Pradesh"], [80, 85, "Bihar"]];

export const offlineLookup = (pin: string): Place | null => {
  if (!isValidPin(pin)) return null;
  const a = OFFLINE3[pin.slice(0, 3)];
  if (a) return { district: a[0], state: a[1] };
  const n = Number(pin.slice(0, 2));
  const b = OFFLINE2.find(([x, y]) => n >= x && n <= y);
  return b ? { district: '', state: b[2] } : null;
};

/** Same request the website makes. Returns null when the PIN does not exist. */
export async function lookupPin(pin: string, preview: boolean): Promise<Place | null> {
  if (preview) return offlineLookup(pin);
  const res = await fetch(`https://api.postalpincode.in/pincode/${pin}`);
  if (!res.ok) throw new Error('unavailable');
  const json = (await res.json()) as { Status: string; PostOffice?: { District: string; State: string }[] }[];
  const po = json?.[0]?.Status === 'Success' ? json[0].PostOffice?.[0] : undefined;
  return po ? { district: po.District, state: po.State } : null;
}

const zone = (pin: string, p: Place) => {
  if (LOCAL.includes(pin)) return 'A';
  const d = p.district.toLowerCase();
  const s = p.state.toLowerCase();
  if (FAST.includes(d) || FAST.includes(s)) return 'A';
  if (s === 'gujarat') return 'B';
  return FAR.test(s) ? 'E' : 'D';
};

const addWorkingDays = (from: Date, n: number) => {
  const x = new Date(from);
  for (let i = 0; i < n; ) {
    x.setDate(x.getDate() + 1);
    if (x.getDay() !== 0) i++; // Sundays don't count
  }
  return x;
};

const istToday = () => new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
const fmt = (d: Date) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

export const estimate = (pin: string, place: Place, today = istToday()) => {
  const z = zone(pin, place);
  const min = DAYS[z];
  const max = z === 'D' ? min + 1 : min;
  const a = fmt(addWorkingDays(today, min));
  const b = fmt(addWorkingDays(today, max));
  return { date: a === b ? a : `${a}–${b}`, location: place.district || place.state, pin };
};

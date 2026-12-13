/** Indian rupee formatting: ₹1,23,456 (no decimals for whole rupees). */
export const rupees = (n: number) =>
  '₹' + Math.round(n).toLocaleString('en-IN');

export const percentOff = (price: number, compareAt?: number | null) =>
  compareAt && compareAt > price ? Math.round((1 - price / compareAt) * 100) : 0;

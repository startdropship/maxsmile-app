export type ImgSrc = number | { uri: string };
import data from '../data/catalog.json';
import { PRODUCT_IMAGES } from '../data/images';

export type Product = {
  id: string;
  title: string;
  price: number;
  compareAt: number | null;
  category: string;
  tag?: string | null;
  images: ImgSrc[];
  /** Shopify variant GID, filled in live mode; used for the cart and checkout. */
  variantId?: string;
  available: boolean;
};

export type Category = { id: string; title: string; count: number; items: string[]; image: string };

export type Review = { author: string; rating: number; title: string; body: string; date: string; photos: string[] };

type RawProduct = { id: string; title: string; price: number; compareAt: number | null; cat: string; tag?: string | null; images: string[] };

const toProduct = (p: RawProduct): Product => ({
  id: p.id,
  title: p.title,
  price: p.price,
  compareAt: p.compareAt,
  category: p.cat,
  tag: p.tag,
  images: p.images.map((k) => PRODUCT_IMAGES[k] as ImgSrc).filter(Boolean),
  available: true,
});

const RAW = data.products as unknown as Record<string, RawProduct>;
export const PRODUCTS: Record<string, Product> = Object.fromEntries(Object.entries(RAW).map(([k, v]) => [k, toProduct(v)]));
export const CATEGORIES = data.categories as Category[];
export const REVIEWS = data.reviews as unknown as Record<string, { avg: number; count: number; breakdown: number[]; reviews: Review[] }>;
export const FBT = data.fbt as Record<string, string[]>;
export const VIDEOS = data.videos as { id: string; title: string; products: string[]; views: string; thumb: string }[];
export const PRICE_TIERS = data.priceTiers as { max: number; items: string[] }[];
export const MEGA_DEALS = (data.megaDeals as { mega: string[] }).mega;

export const product = (id: string) => PRODUCTS[id];
export const products = (ids: string[]) => ids.map((i) => PRODUCTS[i]).filter(Boolean);
export const allProducts = () => Object.values(PRODUCTS);
export const underPrice = (max: number) => allProducts().filter((p) => p.price <= max).sort((a, b) => a.price - b.price);
export const bestSellers = () => allProducts().filter((p) => p.tag === 'Bestseller');
export const newArrivals = () => allProducts().filter((p) => p.tag === 'New');

export const search = (q: string) => {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return allProducts().filter((p) => words.every((w) => p.title.toLowerCase().includes(w) || p.category.includes(w)));
};

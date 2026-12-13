import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { PRODUCTS } from './catalog';
import { FIRST_APP_ORDER_OFF, FREE_SHIPPING_FROM, SHIPPING_FEE, automaticFor } from './offers';
import { maxRedeemable, pointsEarned } from './points';

export type CartLines = Record<string, number>;

export type Totals = {
  items: number; mrp: number; subtotal: number; mrpSaving: number;
  automatic: { label: string; amount: number } | null;
  firstAppOrder: number; points: number; shipping: number; total: number;
  toFreeShipping: number; pointsToEarn: number;
};

/** Same maths as the designs. Final prices are always re-checked by Shopify at checkout. */
export function totals(lines: CartLines, opts: { firstAppOrder: boolean; usePoints: boolean; balance: number }): Totals {
  const keys = Object.keys(lines).filter((k) => lines[k] > 0 && PRODUCTS[k]);
  const items = keys.reduce((a, k) => a + lines[k], 0);
  const subtotal = keys.reduce((a, k) => a + PRODUCTS[k].price * lines[k], 0);
  const mrp = keys.reduce((a, k) => a + (PRODUCTS[k].compareAt ?? PRODUCTS[k].price) * lines[k], 0);
  const auto = automaticFor(items);
  const automatic = auto ? { label: auto.label, amount: Math.round((subtotal * auto.percent) / 100) } : null;
  const afterAuto = subtotal - (automatic?.amount ?? 0);
  const firstAppOrder = items && opts.firstAppOrder ? FIRST_APP_ORDER_OFF : 0;
  const points = opts.usePoints ? maxRedeemable(opts.balance, afterAuto) : 0;
  const shipping = items && afterAuto < FREE_SHIPPING_FROM ? SHIPPING_FEE : 0;
  const goods = Math.max(0, afterAuto - firstAppOrder - points);
  return {
    items, mrp, subtotal, mrpSaving: mrp - subtotal, automatic, firstAppOrder, points, shipping,
    total: goods + shipping,
    toFreeShipping: items ? Math.max(0, FREE_SHIPPING_FROM - afterAuto) : 0,
    pointsToEarn: pointsEarned(goods),
  };
}

type Ctx = {
  lines: CartLines;
  add: (id: string, qty?: number) => void;
  setQty: (id: string, qty: number) => void;
  clear: () => void;
  usePoints: boolean;
  setUsePoints: (v: boolean) => void;
  count: number;
};

const CartCtx = createContext<Ctx | null>(null);
const KEY = 'maxsmile.cart.v1';

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLines>({});
  const [usePoints, setUsePoints] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => {
        if (!v) return;
        const parsed = JSON.parse(v) as unknown;
        if (parsed && typeof parsed === 'object') {
          // Only keep known products with sane quantities.
          const clean: CartLines = {};
          for (const [k, q] of Object.entries(parsed as Record<string, unknown>)) {
            if (PRODUCTS[k] && Number.isInteger(q) && (q as number) > 0 && (q as number) <= 20) clean[k] = q as number;
          }
          setLines(clean);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    AsyncStorage.setItem(KEY, JSON.stringify(lines)).catch(() => {});
  }, [lines]);

  const value = useMemo<Ctx>(
    () => ({
      lines,
      add: (id, qty = 1) => setLines((l) => ({ ...l, [id]: Math.min(20, (l[id] ?? 0) + qty) })),
      setQty: (id, qty) =>
        setLines((l) => {
          const n = { ...l };
          if (qty <= 0) delete n[id];
          else n[id] = Math.min(20, qty);
          return n;
        }),
      clear: () => setLines({}),
      usePoints,
      setUsePoints,
      count: Object.values(lines).reduce((a, b) => a + b, 0),
    }),
    [lines, usePoints],
  );
  return <CartCtx.Provider value={value}>{children}</CartCtx.Provider>;
}

export const useCart = () => {
  const c = useContext(CartCtx);
  if (!c) throw new Error('useCart must be used inside CartProvider');
  return c;
};

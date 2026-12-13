import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { PREVIEW_MODE } from './config';
import { isValidPin, lookupPin } from './edd';

/**
 * The shopper's delivery PIN. In the live app it starts from the signed-in customer's default
 * address (Customer Account API) and otherwise from the last PIN they entered.
 */
type Ctx = { pin: string; place: string; setPin: (pin: string) => Promise<boolean> };
const DeliveryCtx = createContext<Ctx | null>(null);
const KEY = 'maxsmile.pin.v1';

export function DeliveryProvider({ children }: { children: React.ReactNode }) {
  const [pin, setPinState] = useState('110017');
  const [place, setPlace] = useState('South Delhi');

  const setPin = async (next: string) => {
    if (!isValidPin(next)) return false;
    const p = await lookupPin(next, PREVIEW_MODE);
    if (!p) return false;
    setPinState(next);
    setPlace(p.district || p.state);
    AsyncStorage.setItem(KEY, next).catch(() => {});
    return true;
  };

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => { if (v) void setPin(v); }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <DeliveryCtx.Provider value={{ pin, place, setPin }}>{children}</DeliveryCtx.Provider>;
}

export const useDelivery = () => {
  const c = useContext(DeliveryCtx);
  if (!c) throw new Error('useDelivery must be used inside DeliveryProvider');
  return c;
};

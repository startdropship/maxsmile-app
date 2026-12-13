import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/** Customer tokens are stored encrypted on the phone (Keychain / Keystore). Never in AsyncStorage. */
const KEY = 'maxsmile.customer.token';

export async function saveToken(token: string) {
  if (Platform.OS === 'web') return; // web preview keeps nothing
  await SecureStore.setItemAsync(KEY, token, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
}
export async function readToken() {
  if (Platform.OS === 'web') return null;
  return SecureStore.getItemAsync(KEY);
}
export async function clearToken() {
  if (Platform.OS === 'web') return;
  await SecureStore.deleteItemAsync(KEY);
}

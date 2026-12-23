// Where the Google sign-in may send the shopper back to: only the app itself.
// maxsmile:// and shop.<id>.app:// are the installed app; exp:// is the Expo Go test app.
// exp:// only on Expo's own update host, so the sign-in can never be handed to another address.
export function okReturn(u) {
  if (typeof u !== 'string' || u.length >= 300) return '';
  if (/^(maxsmile|shop\.\d{6,20}\.app):\/\/[A-Za-z0-9._~:/?#=&%+-]*$/.test(u)) return u;
  if (/^exps?:\/\/u\.expo\.dev\/[A-Za-z0-9._~:/?#=&%+-]*$/.test(u)) return u;
  return '';
}

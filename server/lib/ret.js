// Where the Google sign-in may send the shopper back to: only the app itself.
// maxsmile:// and shop.<id>.app:// are the installed app; exp:// is the Expo Go test app.
export function okReturn(u) {
  return typeof u === 'string' && u.length < 300 && /^(maxsmile|shop\.\d{6,20}\.app|exps?):\/\/[A-Za-z0-9._~:/?#=&%+-]*$/.test(u) ? u : '';
}

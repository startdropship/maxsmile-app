import fs from 'fs';
import path from 'path';

// On Android the WebView's decelerationRate is a number. Passing the word
// "normal" there stops the app from opening, so it must be iOS only.
test('decelerationRate is only set on iOS', () => {
  const src = fs.readFileSync(path.join(__dirname, '../src/components/AppWebView.tsx'), 'utf8');
  expect(src).not.toMatch(/^\s*decelerationRate="normal"/m);
  expect(src).toContain("Platform.OS === 'ios' ? { decelerationRate");
});

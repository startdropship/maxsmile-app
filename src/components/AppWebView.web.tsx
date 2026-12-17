import React, { useEffect, useRef } from 'react';
import store from '../../stores/active';
import APP_HTML from '../web/appHtml';

// Web preview of the same screens, for testing in a browser.
export default function AppWebView() {
  const ref = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      // only the app's own frame may talk to this page
      if (!ref.current || e.source !== ref.current.contentWindow) return;
      try {
        const m = JSON.parse(String(e.data));
        if (m.t === 'share' && typeof m.text === 'string' && navigator.share) navigator.share({ text: m.text.slice(0, 500) }).catch(() => {});
      } catch {
        /* not ours */
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);
  const html = APP_HTML.replace('</head>', '<script>window.__INSETS={top:20,bottom:16};</script></head>');
  return React.createElement('iframe', {
    ref,
    srcDoc: html,
    title: store.name,
    allow: 'autoplay; encrypted-media; fullscreen',
    style: { border: 0, width: '100%', height: '100vh', display: 'block' },
  });
}

// Turns src/web/appHtml.ts into a page that opens a chosen screen: app.html?s=home&y=0
const fs = require('fs');
let src = fs.readFileSync('src/web/appHtml.ts', 'utf8')
  .replace('const APP_HTML: string', 'const APP_HTML')
  .replace('export default APP_HTML;', 'module.exports = APP_HTML;');
const m = { exports: {} };
new Function('module', 'exports', src)(m, m.exports);
const HOOK = `<script>window.addEventListener('load',function(){setTimeout(function(){var q=new URLSearchParams(location.search),s=q.get('s'),y=+(q.get('y')||0);if(!s)return;try{if(s==='prod'){S.prod=S.prod||'juicer'}if(s!=='home')go(s,false)}catch(e){}setTimeout(function(){var b=document.querySelector('#app .body');if(b&&y)b.scrollTop=y},500)},400)})</script>`;
fs.mkdirSync('site', { recursive: true });
fs.writeFileSync('site/app.html', m.exports.replace('</body>', HOOK + '</body>'));
console.log('page bytes', fs.statSync('site/app.html').size);

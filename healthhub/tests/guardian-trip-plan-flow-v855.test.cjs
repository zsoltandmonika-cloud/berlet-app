'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../guardian');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const css=fs.readFileSync(path.join(root,'guardian-trip-flow-v854.css'),'utf8');

test('Trip Plan Flow uses the cache-busted clear-contrast stylesheet',()=>{
 assert.ok(html.includes('guardian-trip-flow-v854.css?v=855-clear-premium-guide'));
});

test('Trip Plan Flow uses the dark profile-aware panel instead of the pale blurred glass',()=>{
 const start=css.indexOf('.hh-smart-trip-guide-v805{',css.indexOf('v855'));
 assert.ok(start>=0,'premium guide override exists');
 const end=css.indexOf('}',start),rule=css.slice(start,end);
 assert.match(rule,/background:var\(--fgp-panel/);
 assert.match(rule,/color:var\(--fgp-ink/);
 assert.match(rule,/backdrop-filter:none!important/);
 assert.match(rule,/opacity:1!important/);
 assert.match(rule,/filter:none!important/);
 assert.match(css,/\.hh-trip-flow-copy-v854 strong\{[\s\S]*?color:var\(--fgp-ink/);
 assert.match(css,/\.hh-trip-flow-copy-v854 small\)\{[\s\S]*?color:var\(--fgp-muted/);
 assert.match(css,/\.shell\[data-hh-skin="lena-premium"\]/);
});

const test=require('node:test'),assert=require('node:assert/strict');
require('./sho-spoken-text-v1.js');
const {prepare}=globalThis.SHOSpokenText;
test('preserve answer, remove citations, image placeholders and source appendix',()=>{
 const x=prepare('## Eredmény\n\nA termék ára 24 990 Ft. [F1]\n[[photo:termék]]\nA [gyártó](https://example.com) leírása.\n\n## Források\n[F1](https://example.com/source)\n### További forrás\nMásodik URL\n## Következő lépés\nEllenőrizd a méretet.');
 assert.match(x.text,/24 990 Ft/);assert.match(x.text,/gyártó leírása/);assert.match(x.text,/Ellenőrizd a méretet/);
 assert.doesNotMatch(x.text,/https|F1|photo:|Második URL|Források/);
 assert.equal(x.omitted.sources,1);assert.equal(x.omitted.images,1);
});
test('table values retain their labels and order',()=>{
 const x=prepare('| Eszköz | Ár | Tömeg |\n|---|---|---|\n| A | 10 000 Ft | 2 kg |\n| B | 20 000 Ft | 3 kg |');
 assert.equal(x.text,'Eszköz: A; Ár: 10 000 Ft; Tömeg: 2 kg.\nEszköz: B; Ár: 20 000 Ft; Tömeg: 3 kg.');
});
test('preserve numerical visual data, suppress raw JSON and code',()=>{
 const x=prepare('~~~\n'.replace(/~/g,'')+'\x60\x60\x60chart\n'+JSON.stringify({title:'Költség',unit:'Ft',items:[{label:'A',value:12500},{label:'B',value:25000}],note:'B kétszer annyi.'})+'\n\x60\x60\x60\n\x60\x60\x60js\nconst a=1;\n\x60\x60\x60');
 assert.match(x.text,/A: 12500 Ft/);assert.match(x.text,/B: 25000 Ft/);assert.match(x.text,/B kétszer annyi/);assert.doesNotMatch(x.text,/const a|items/);assert.equal(x.omitted.code,1);
});
test('no full answer limit, paragraph breaks retained',()=>{
 const text='Ez egy teljes bekezdés, 42 adatponttal.\n\n'.repeat(500);
 const x=prepare(text);assert.equal(x.text,text.trim());
});

'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8');
const dir='app/src/main/java/hu/zsoltmonika/healthhubbridge/';
const p=read(dir+'ConnectOneWidgetProvider.kt'),r=read(dir+'ConnectOneLiveWidgetRenderer.kt');
const xml=read('app/src/main/res/layout/connect_one_widget.xml'),row=read('app/src/main/res/layout/connect_one_widget_row.xml'),cell=read('app/src/main/res/layout/connect_one_widget_cell.xml'),chrome=read(dir+'PremiumWidgetChrome.kt');
test('manual refresh saves instance configuration first and queues update',()=>{
 const save=p.slice(p.indexOf('fun saveForm()'),p.indexOf('autoPair.setOnClickListener'));
 assert.ok(save.includes('putString("widget:$id",cfg.encode()).commit()'));
 assert.ok(save.indexOf('.commit()')<save.indexOf('schedule(this,afterPairing=true)'));
 assert.match(p,/if\(cfg.type !in 1\.\.2 \|\| cfg.type==requested\)return/);
 assert.match(p,/if\(cfg.type!=0\)return/);
 assert.match(r,/snapshot.type!=type/);
});
test('account cards are horizontal groups, not a clipped vertical ListView',()=>{
 assert.match(xml,/<LinearLayout android:id="@\+id\/co_widget_accounts"/);
 assert.doesNotMatch(xml,/<ListView android:id="@\+id\/co_widget_accounts"/);
 assert.match(r,/entries.chunked\(3\)/);
 assert.match(read('app/src/main/res/layout/co_premium_chip_row.xml'),/android:orientation="horizontal"/);
 assert.match(p,/accountCommand[\s\S]*FLAG_IMMUTABLE/);
});
test('calendar grid above detail list, sender before subject, visible account colors and direct click',()=>{
 assert.ok(xml.indexOf('co_widget_grid')<xml.indexOf('co_widget_list'));
 assert.ok(row.indexOf('co_row_sender')<row.indexOf('co_row_title'));
 assert.match(r,/PremiumWidgetChrome.monogram/);
 assert.match(r,/PremiumWidgetFormat.sameDay/);
 assert.match(r,/setOnClickFillInIntent\(R.id.co_row_root/);
 assert.match(chrome,/#422C32/);assert.match(chrome,/#AD7E70/);assert.match(chrome,/#EDC0AE/);
 assert.match(chrome,/#202934/);assert.match(chrome,/#647080/);assert.match(chrome,/#CBD3DF/);
 assert.match(chrome,/val radius=12f\*density/);
 assert.match(cell,/co_cell_dot3/);assert.match(r,/setBackgroundResource",R\.drawable\.co_day_selected/);
 assert.match(p,/getSharedPreferences\("connect_one_widget_pilot_v1"/);
});

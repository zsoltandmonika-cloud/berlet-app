import test from 'node:test';
import assert from 'node:assert/strict';
import {baselineLauncher,baselineHandoff,nativeLauncher,nativeHandoff,stageLauncher,rollbackLauncher} from './native-launcher-patch.mjs';
test('only two exact launcher spans change and rollback is identical',()=>{const before='prefix'+baselineLauncher+' unchanged '+baselineHandoff+'suffix';const after=stageLauncher(before);assert.equal(after,'prefix'+nativeLauncher+' unchanged '+nativeHandoff+'suffix');assert.equal(rollbackLauncher(after),before);assert.ok(!nativeLauncher.includes('target="_blank"'));assert.ok(nativeHandoff.includes("./mission-control/index.html#theme="))});
test('stale or duplicate baseline fails closed',()=>{assert.throws(()=>stageLauncher('changed'));assert.throws(()=>stageLauncher(baselineLauncher+baselineLauncher+baselineHandoff))});

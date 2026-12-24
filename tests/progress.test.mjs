import test from 'node:test';
import assert from 'node:assert/strict';
import {freshState,dailyStats} from '../public/engine.js';
test('A new account starts at zero completion when no review words exist',()=>{
 const s=freshState();
 assert.equal(dailyStats(s,'2026-10-08').completion,0);
 assert.equal(dailyStats(s,'2026-10-08').complete,false);
});

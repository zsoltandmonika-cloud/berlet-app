import {test} from 'node:test';
import assert from 'node:assert/strict';
import {encodeEventFile,EVENT_FILE_MAX} from './calendar-file-panel.mjs';
import {projectCalendarPlaces} from './calendar-saved-places.mjs';
test('binary file encoding and size bound',async()=>{
 const f=new File(['abc'],'fixture.pdf');assert.deepEqual(await encodeEventFile(f),{name:'fixture.pdf',size:3,contentBytes:'YWJj'});
 await assert.rejects(encodeEventFile({name:'../bad',size:3}),/invalid_calendar_attachment/);
 await assert.rejects(encodeEventFile({name:'test.pdf',size:EVENT_FILE_MAX+1}),/attachment_too_large/);
});
test('existing favorite rows projected to explicit address suggestions only',()=>{
 assert.deepEqual(projectCalendarPlaces([{label:'Fixture',place_name:'Example street',subtitle:'Budapest',latitude:47,longitude:19},{place_name:'Invalid',latitude:100,longitude:19}]),[{label:'Fixture',address:'Example street, Budapest'}]);
 assert.throws(()=>projectCalendarPlaces(new Array(41)),/invalid_calendar_places/);
});

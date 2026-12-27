import test from "node:test";
import assert from "node:assert/strict";
import {
  validWidgetSecret,
  hashWidgetSecret,
  validateWidgetCalendarLabelsRequest,
  projectWidgetCalendarLabels
} from "./contract.mjs";

test("paired device secrets are 256-bit base64url values and hash deterministically",async()=>{
  assert.equal(validWidgetSecret("A".repeat(43)),true);
  assert.equal(validWidgetSecret("A".repeat(42)),false);
  assert.equal(await hashWidgetSecret("A".repeat(43)).then(x=>x.length),64);
  assert.equal(await hashWidgetSecret("abc").catch(()=>""),"");
});

test("widget label request is exact and profile-bound",()=>{
  assert.deepEqual(validateWidgetCalendarLabelsRequest({profile:"m",showTitles:true,showDetails:false}),
    {profile:"m",showTitles:true,showDetails:false});
  assert.throws(()=>validateWidgetCalendarLabelsRequest({profile:"m",showTitles:true,showDetails:false,token:"x"}));
  assert.throws(()=>validateWidgetCalendarLabelsRequest({profile:"admin",showTitles:true,showDetails:false}));
});

test("widget labels contain only validated metadata, never event content",()=>{
  const rows=projectWidgetCalendarLabels([{
    connection_id:"cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    provider:"outlook",event_id:"event-123",event_start:"2026-12-27T10:00:00Z",
    assigned_to:"monika",label:"Család",color:"#c49a89"
  }],"m");
  assert.deepEqual(Object.keys(rows[0]),["connection_id","provider","event_id","event_start","assigned_to","label","color"]);
  assert.equal(rows[0].color,"#C49A89");
  assert.throws(()=>projectWidgetCalendarLabels([{connection_id:"bad"}],"m"));
});

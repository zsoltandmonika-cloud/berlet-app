import test from "node:test";
import assert from "node:assert/strict";
import {
  CALENDAR_ASSIGNEES,
  calendarEventLabelKey,
  defaultCalendarAssignee,
  defaultCalendarColor,
  projectCalendarLabel
} from "./calendar-labels.mjs";

const valid = {
  profile_key:"monika",
  provider:"outlook",
  connection_id:"cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  event_id:"event-123",
  event_start:"2026-12-27T10:00:00.000Z",
  assigned_to:"zsolt",
  label:"Munka",
  color:"#AEBAC9"
};

test("profile defaults preserve the SHO Rosegold and Platinum identities",()=>{
  assert.equal(defaultCalendarAssignee("monika"),"monika");
  assert.equal(defaultCalendarAssignee("zsolt"),"zsolt");
  assert.equal(defaultCalendarColor("monika"),"#C49A89");
  assert.equal(defaultCalendarColor("zsolt"),"#AEBAC9");
  assert.equal(CALENDAR_ASSIGNEES.shared.color,"#83A99C");
});

test("calendar labels are normalized and retain provider event identity",()=>{
  const row=projectCalendarLabel({...valid,label:"  Munka  ",color:"#aebac9"});
  assert.equal(row.label,"Munka");
  assert.equal(row.color,"#AEBAC9");
  assert.equal(row.event_start,"2026-12-27T10:00:00.000Z");
  assert.equal(calendarEventLabelKey(row.provider,row.connection_id,row.event_id),
    JSON.stringify(["outlook","cccccccc-cccc-4ccc-8ccc-cccccccccccc","event-123"]));
});

test("calendar labels reject cross-profile, invalid identity and unsafe text",()=>{
  for(const patch of [
    {profile_key:"admin"},
    {provider:"imap"},
    {connection_id:"not-a-uuid"},
    {event_id:"bad\nid"},
    {event_start:"not-a-date"},
    {assigned_to:"other"},
    {label:"x".repeat(61)},
    {label:"unsafe\u0000text"},
    {color:"red"}
  ]) assert.throws(()=>projectCalendarLabel({...valid,...patch}),/invalid_calendar_label/);
});

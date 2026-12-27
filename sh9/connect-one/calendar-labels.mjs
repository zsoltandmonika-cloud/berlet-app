const PROVIDERS = new Set(["gmail","outlook","m365"]);
const PROFILES = new Set(["zsolt","monika"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX = /^#[0-9a-f]{6}$/i;

export const CALENDAR_ASSIGNEES = Object.freeze({
  zsolt: Object.freeze({label:"Zsolt", color:"#AEBAC9"}),
  monika: Object.freeze({label:"Mónika", color:"#C49A89"}),
  shared: Object.freeze({label:"Közös", color:"#83A99C"})
});

export function defaultCalendarAssignee(profileKey) {
  if (!PROFILES.has(profileKey)) throw Error("invalid_profile");
  return profileKey;
}

export function defaultCalendarColor(assignee) {
  if (!Object.hasOwn(CALENDAR_ASSIGNEES, assignee)) throw Error("invalid_assignee");
  return CALENDAR_ASSIGNEES[assignee].color;
}

export function calendarEventLabelKey(provider, connectionId, eventId) {
  return JSON.stringify([provider, connectionId, eventId]);
}

export function projectCalendarLabel(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw Error("invalid_calendar_label");
  const profile_key = input.profile_key ?? input.profileKey;
  const provider = input.provider;
  const connection_id = input.connection_id ?? input.connectionId;
  const event_id = input.event_id ?? input.eventId;
  const assigned_to = input.assigned_to ?? input.assignedTo;
  const label = input.label ?? "";
  const color = input.color;
  const event_start = input.event_start ?? input.eventStart ?? null;

  if (!PROFILES.has(profile_key) || !PROVIDERS.has(provider) || !UUID.test(connection_id ?? "") ||
      typeof event_id !== "string" || !event_id.trim() || event_id.length > 512 || /[\x00-\x1f\x7f]/.test(event_id) ||
      !Object.hasOwn(CALENDAR_ASSIGNEES, assigned_to) ||
      typeof label !== "string" || label.length > 60 || /[\x00-\x1f\x7f]/.test(label) ||
      typeof color !== "string" || !HEX.test(color) ||
      event_start !== null && (typeof event_start !== "string" || !Number.isFinite(Date.parse(event_start)))) throw Error("invalid_calendar_label");

  return Object.freeze({
    profile_key,
    provider,
    connection_id,
    event_id,
    event_start,
    assigned_to,
    label: label.trim(),
    color: color.toUpperCase()
  });
}

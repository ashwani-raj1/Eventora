import { test } from "node:test";
import assert from "node:assert/strict";
import { availability } from "../server/availability.js";

const now = new Date("2027-01-02T00:00:00Z");
const event = {
  status: "published",
  closed: false,
  opens: "2027-01-01T00:00:00Z",
  closes: "2027-01-03T00:00:00Z",
  count: 9,
  capacity: 10,
  ticketCounts: { general: 4, student: 5 },
  tickets: [
    { id: "general", capacity: 4 },
    { id: "student", capacity: 12 },
  ],
};
test("category and overall caps both constrain availability", () => {
  const result = availability(event, now);
  assert.equal(result.remaining, 1);
  assert.deepEqual(
    result.tickets.map((ticket) => ticket.remaining),
    [0, 1],
  );
  assert.equal(availability({ ...event, count: 10 }, now).reason, "This event is sold out.");
  assert.equal(availability({ ...event, capacity: 30, tickets: [event.tickets[0]] }, now).remaining, 0);
});

test("registrations stop at the close instant or when paused or cancelled", () => {
  assert.equal(availability(event, new Date(event.closes)).reason, "Registration has ended.");
  assert.equal(availability(event, new Date("2026-12-31T00:00:00Z")).reason, "Registration opens soon.");
  assert.equal(availability({ ...event, closed: true }, now).reason, "Registration is closed.");
  assert.equal(
    availability({ ...event, status: "cancelled" }, now).reason,
    "This event has been cancelled.",
  );
});

test("registrations stop at event start even when the configured deadline is later", () => {
  const starting = { ...event, start: now.toISOString() };
  assert.equal(availability(starting, new Date(now.getTime() - 1)).reason, "");
  assert.equal(availability(starting, now).reason, "Registration has ended.");
});

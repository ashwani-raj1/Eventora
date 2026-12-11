import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const base = process.env.EVENTORA_TEST_URL || "http://localhost:4000";
async function request(path, { body, method = "GET", cookie = "", expected = 200 } = {}) {
  const multipart = body instanceof FormData;
  const response = await fetch(base + "/api" + path, {
    method,
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body && !multipart ? { "Content-Type": "application/json" } : {}),
    },
    body: body && (multipart ? body : JSON.stringify(body)),
  });
  const raw = await response.text();
  assert.equal(response.status, expected, path + ": " + raw);
  return {
    data: raw && (response.headers.get("content-type")?.includes("json") ? JSON.parse(raw) : raw),
    cookie: response.headers.get("set-cookie")?.split(";")[0],
  };
}
async function signUp(name) {
  const body = new FormData();
  const values = {
    name,
    email: randomUUID() + "@example.com",
    phone: "+15550102020",
    password: randomUUID(),
    description: "Smoke test organization",
  };
  for (const [key, value] of Object.entries(values)) body.set(key, value);
  return (await request("/auth/signup", { method: "POST", body })).cookie;
}
const fixture = () => {
  const start = new Date(Date.now() + 86400000).toISOString();
  return {
    name: "Smoke test event",
    description: "Validation event",
    category: "Workshop",
    start,
    end: new Date(Date.now() + 172800000).toISOString(),
    venue: "Test studio",
    mode: "Offline",
    organizer: "Smoke test",
    contact: "hello@example.com",
    color: "#5446df",
    font: "Sans",
    sections: [{ id: randomUUID(), type: "Event Schedule", title: "Schedule", body: "10:00 Welcome" }],
    fields: [
      { id: randomUUID(), type: "email", label: "Email", required: true },
      { id: randomUUID(), type: "select", label: "Track", required: true, options: ["A", "B"] },
    ],
    tickets: [{ id: randomUUID(), name: "General admission", capacity: 1 }],
    capacity: 1,
    opens: new Date(Date.now() - 60000).toISOString(),
    closes: start,
  };
};
const cookie = await signUp("Smoke organizer");
const outsider = await signUp("Smoke outsider");
const input = fixture();
const { data: event } = await request("/events", { method: "POST", body: input, cookie, expected: 201 });
const ownerPath = "/events/" + event._id;
const publicPath = "/public/" + event.slug;
try {
  await request(ownerPath, { cookie: outsider, expected: 404 });
  await request(ownerPath + "/participants", { cookie: outsider, expected: 404 });
  await request(publicPath, { expected: 404 });
  const directoryPath = "/public?q=Smoke%20test%20event&category=Workshop&timing=upcoming";
  const { data: beforePublish } = await request(directoryPath);
  assert.ok(!beforePublish.events.some((item) => item.slug === event.slug));
  await request(ownerPath + "/status", { cookie, method: "PATCH", body: { action: "publish" } });
  const { data: directory } = await request(directoryPath);
  const listed = directory.events.find((item) => item.slug === event.slug);
  assert.ok(listed);
  assert.equal(listed.fields, undefined);
  assert.equal(listed.contact, undefined);
  const { data: page } = await request(publicPath);
  assert.equal(page.availability.remaining, 1);
  const body = {
    formVersion: page.formVersion,
    ticketId: input.tickets[0].id,
    answers: { [input.fields[0].id]: "guest@example.com", [input.fields[1].id]: "A" },
  };
  await request(publicPath + "/register", {
    method: "POST",
    body: { ...body, answers: { ...body.answers, [input.fields[1].id]: "Unknown" } },
    expected: 400,
  });
  const attempts = await Promise.all(
    [1, 2].map(() =>
      fetch(base + "/api" + publicPath + "/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    ),
  );
  assert.deepEqual(attempts.map((response) => response.status).sort(), [201, 409]);
  const { data: participants } = await request(ownerPath + "/participants?q=guest", { cookie });
  assert.equal(participants.total, 1);
  assert.equal(participants.rows[0].answers[1].value, "A");
  const { data: csv } = await request(ownerPath + "/participants?format=csv", { cookie });
  assert.match(csv, /guest@example.com/);
  await request(ownerPath + "/status", { cookie, method: "PATCH", body: { action: "unpublish" } });
  await request(publicPath, { expected: 404 });
  const { data: afterUnpublish } = await request(directoryPath);
  assert.ok(!afterUnpublish.events.some((item) => item.slug === event.slug));
  console.log(
    "Smoke test passed: tenant isolation, publishing, validation, concurrent capacity, listing and CSV.",
  );
} finally {
  await request(ownerPath, { cookie, method: "DELETE", expected: 204 });
}

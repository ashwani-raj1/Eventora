import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAnswers } from "../server/domain.js";

const fields = [
  { id: "mail", label: "Email", type: "email", required: true },
  { id: "options", label: "Sessions", type: "checkbox", options: ["A", "B"], required: true },
  { id: "phone", label: "Phone", type: "phone", required: false },
  { id: "count", label: "Years", type: "number", required: false },
  { id: "day", label: "Date", type: "date", required: false },
];
test("registration answers preserve falsey legitimate values and snapshot field metadata", () => {
  const data = parseAnswers(fields, {
    mail: " Guest@Example.com ",
    options: ["A", "A"],
    count: 0,
    day: "2027-01-02",
    injected: "ignored",
  });
  assert.deepEqual(
    data.map((answer) => answer.value),
    ["guest@example.com", ["A"], 0, "2027-01-02"],
  );
  assert.equal(data[1].label, "Sessions");
});
test("invalid dynamic answers are rejected", () => {
  const valid = { mail: "guest@example.com", options: ["A"] };
  for (const invalid of [
    { mail: "bad" },
    { options: ["C"] },
    { options: [] },
    { phone: "123" },
    { count: "Infinity" },
    { day: "2027-02-30" },
  ]) {
    assert.throws(() => parseAnswers(fields, { ...valid, ...invalid }), { status: 400 });
  }
});

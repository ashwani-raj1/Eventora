import { z } from "zod";

const line = (max = 180) => z.string().trim().min(1).max(max);
const optional = (max = 500) => z.string().trim().max(max).default("");
const url = z
  .union([
    z.literal(""),
    z
      .string()
      .max(1000)
      .url()
      .refine((value) => /^https?:\/\//i.test(value), "Use an HTTP or HTTPS URL"),
  ])
  .default("");
const date = z.string().datetime();
export const email = z
  .string()
  .trim()
  .max(254)
  .email()
  .transform((value) => value.toLowerCase());
export const phone = z
  .string()
  .trim()
  .regex(/^\+?[\d ()-]{7,24}$/)
  .refine(
    (value) => value.replace(/\D/g, "").length >= 7 && value.replace(/\D/g, "").length <= 15,
    "Enter a valid phone number",
  );
export const password = z
  .string()
  .min(8)
  .refine((value) => Buffer.byteLength(value) <= 72, "Password exceeds 72 bytes");
export const organization = z.object({ name: line(), email, phone, password, description: line(3000) });
const fieldTypes = [
  "text",
  "textarea",
  "email",
  "phone",
  "number",
  "select",
  "radio",
  "checkbox",
  "date",
];
const field = z.object({
  id: z.string().uuid(),
  label: line(100),
  type: z.enum(fieldTypes),
  required: z.boolean(),
  options: z.array(line(100)).max(30).default([]),
});
const section = z.object({
  id: z.string().uuid(),
  type: z.enum([
    "About the Event",
    "Event Schedule",
    "Speakers / Guests",
    "Sponsors",
    "Venue Details",
    "FAQs",
    "Contact Information",
  ]),
  title: line(120),
  body: optional(6000),
  image: url,
});
const ticket = z.object({
  id: z.string().uuid(),
  name: line(80),
  capacity: z.number().int().min(1).max(1000000),
});
export const eventInput = z
  .object({
    name: line(),
    description: line(6000),
    category: line(80),
    start: date,
    end: date,
    venue: line(500),
    mode: z.enum(["Online", "Offline"]),
    organizer: line(),
    contact: line(254),
    banner: url,
    logo: url,
    gallery: z.array(url).max(8).default([]),
    video: url,
    heading: optional(180),
    highlights: optional(1200),
    template: z.enum(["Editorial", "Spotlight", "Photo Trail"]).default("Editorial"),
    color: z.string().regex(/^#[0-9a-f]{6}$/i),
    font: z.enum(["Sans", "Serif", "Mono"]),
    sections: z.array(section).max(24),
    fields: z.array(field).max(40),
    tickets: z.array(ticket).min(1).max(20),
    capacity: z.number().int().min(1).max(1000000),
    opens: date,
    closes: date,
  })
  .superRefine((value, ctx) => {
    const issue = (path, message) => ctx.addIssue({ code: "custom", path: [path], message });
    if (value.end <= value.start) issue("end", "Event end must follow event start.");
    if (value.closes <= value.opens || value.closes > value.end)
      issue("closes", "Registration must close after it opens and by the event end.");
    for (const key of ["sections", "fields", "tickets"]) {
      if (new Set(value[key].map((item) => item.id)).size !== value[key].length)
        issue(key, "Item IDs must be unique.");
    }
    if (!value.fields.some((item) => item.type === "email" && item.required))
      issue("fields", "Keep at least one required email field for confirmations.");
    for (const item of value.fields) {
      if (
        ["select", "radio", "checkbox"].includes(item.type) &&
        (!item.options.length || new Set(item.options).size !== item.options.length)
      )
        issue("fields", "Provide distinct options for " + item.label + ".");
    }
  });

export function parseAnswers(fields, raw) {
  const values = [];
  for (const field of fields) {
    const value = raw[field.id];
    const missing =
      value == null ||
      (typeof value === "string" && !value.trim()) ||
      (Array.isArray(value) && !value.length);
    if (missing && !field.required) continue;
    let schema = line(field.type === "textarea" ? 4000 : 500);
    if (field.type === "email") schema = email;
    if (field.type === "phone") schema = phone;
    if (field.type === "number")
      schema = z.union([
        z.number().finite(),
        z
          .string()
          .regex(/^-?(?:\d+\.?\d*|\.\d+)$/)
          .transform(Number)
          .pipe(z.number().finite()),
      ]);
    if (field.type === "date") schema = z.string().date();
    if (["select", "radio"].includes(field.type))
      schema = z.string().refine((option) => field.options.includes(option));
    if (field.type === "checkbox")
      schema = z
        .array(z.string().refine((option) => field.options.includes(option)))
        .min(1)
        .max(field.options.length)
        .transform((options) => [...new Set(options)]);
    const result = schema.safeParse(value);
    if (!result.success)
      throw Object.assign(
        new Error(
          missing ? field.label + " is required." : "Enter a valid value for " + field.label + ".",
        ),
        { status: 400 },
      );
    values.push({ id: field.id, label: field.label, type: field.type, value: result.data });
  }
  return values;
}

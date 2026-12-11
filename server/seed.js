import "dotenv/config";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { Event, Organization } from "./models.js";
import { email, eventInput, password } from "./domain.js";

const sampleCount = 500;
const demoEmail = "demo@eventora.example";
const day = 86400000;
const formats = [
  { category: "Conference", title: "Summit", activity: "Hear short talks and join a moderated panel." },
  { category: "Workshop", title: "Workshop", activity: "Build a small project with guided exercises." },
  { category: "Meetup", title: "Meetup", activity: "Meet peers and share lessons from recent projects." },
  { category: "Webinar", title: "Webinar", activity: "Watch live demonstrations and ask questions." },
  { category: "Hackathon", title: "Hack Day", activity: "Work in teams and present a prototype." },
];
const topics = [
  "Design Systems", "React", "Cloud Infrastructure", "Product Design", "Data Visualization",
  "Open Source", "Mobile Development", "Accessibility", "MongoDB", "Developer Tools",
];
const venues = [
  "Community Studio, Bengaluru",
  "Innovation Hub, Hyderabad",
  "Tech Commons, Pune",
  "Learning Lab, Noida",
  "Community Hall, Dehradun",
];

async function findOrganization(address) {
  const existing = await Organization.findOne({ email: address });
  if (existing) return existing;
  if (address !== demoEmail) {
    throw new Error("Organization not found. Create your account first and use its exact signup email.");
  }
  const plain = password.parse(process.env.DEMO_PASSWORD);
  return Organization.findOneAndUpdate(
    { email: address },
    {
      $setOnInsert: {
        email: address,
        name: "Northstar Collective",
        description: "A community for builders and creative teams.",
        phone: "+15550102020",
        passwordHash: await bcrypt.hash(plain, 12),
        logo: "",
      },
    },
    { upsert: true, new: true },
  );
}

function buildEvent(index, org, now) {
  const format = formats[index % formats.length];
  const topic = topics[Math.floor(index / formats.length) % topics.length];
  const edition = Math.floor(index / (topics.length * formats.length)) + 1;
  const sequence = index + 1;
  const original = org.email === demoEmail
    ? [
        { name: "Build Together Summit", slug: "build-together-summit-demo", after: 14 },
        { name: "Design Systems Workshop", slug: "design-systems-workshop-demo", after: 24 },
        { name: "Community Demo Night", slug: "community-demo-night-demo", after: -20 },
      ][index]
    : undefined;
  const name = original?.name ?? `${topic} ${format.title} - Edition ${edition}`;
  const after = original?.after ?? (index % 5 === 4 ? -(index % 90 + 1) : index % 120 + 2);
  const start = new Date(now.getTime() + after * day);
  const end = new Date(start.getTime() + 4 * 3600000);
  const online = format.category === "Webinar";
  const venue = online ? "Online session" : venues[index % venues.length];
  const description = `Join ${org.name} to explore ${topic}. ${format.activity}`;
  const section = (type, body) => ({ id: randomUUID(), type, title: type, body, image: "" });
  const data = eventInput.parse({
    name,
    description,
    category: original && index === 2 ? "Meetup" : format.category,
    start: start.toISOString(),
    end: end.toISOString(),
    venue,
    mode: online ? "Online" : "Offline",
    organizer: org.name,
    contact: org.email,
    highlights: format.activity,
    template: index % 2 === 0 ? "Editorial" : "Spotlight",
    color: ["#5446df", "#087c72", "#b04350"][index % 3],
    font: "Sans",
    sections: [
      section("About the Event", description),
      section("Event Schedule", "Opening and introductions\nMain session\nDiscussion and closing"),
      section("Venue Details", venue),
    ],
    fields: [
      { id: randomUUID(), type: "text", label: "Full name", required: true },
      { id: randomUUID(), type: "email", label: "Email", required: true },
      {
        id: randomUUID(), type: "select", label: "Experience level", required: false,
        options: ["Beginner", "Intermediate", "Advanced"],
      },
    ],
    tickets: [
      { id: randomUUID(), name: "General admission", capacity: 60 + (index % 4) * 20 },
      { id: randomUUID(), name: "Student pass", capacity: 25 },
    ],
    capacity: 75 + (index % 4) * 20,
    opens: new Date(start.getTime() - 30 * day).toISOString(),
    closes: start.toISOString(),
  });
  const prefix = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const slug = original?.slug ?? `${prefix}-sample-${org.id}-${sequence}`;
  const status = index % 10 === 8 ? "cancelled" : (index === 1 || index % 5 === 3) ? "draft" : "published";
  return {
    updateOne: {
      filter: { organization: org._id, slug },
      update: {
        $setOnInsert: {
          ...data, slug, status, closed: status === "cancelled", createdAt: now, updatedAt: now,
        },
      },
      upsert: true,
      timestamps: false,
    },
  };
}

if (process.env.NODE_ENV === "production") throw new Error("The seed command is for development.");
if (!process.env.MONGODB_URI) throw new Error("Set MONGODB_URI in .env before seeding.");
const address = email.parse(process.argv[2] ?? demoEmail);
try {
  await mongoose.connect(process.env.MONGODB_URI);
  await Promise.all([Event.init(), Organization.init()]);
  const org = await findOrganization(address);
  const now = new Date();
  const operations = Array.from({ length: sampleCount }, (_, index) => buildEvent(index, org, now));
  const result = await Event.bulkWrite(operations);
  console.log(`Sample events for ${address}: ${result.upsertedCount} added, ${result.matchedCount} already present.`);
} finally {
  await mongoose.disconnect();
}


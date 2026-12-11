import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import multer from "multer";
import mongoose from "mongoose";
import { v2 as cloudinary } from "cloudinary";
import { createHash, randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import { z, ZodError } from "zod";
import { Event, Organization, Registration } from "./models.js";
import { availability } from "./availability.js";
import { email, eventInput, organization, parseAnswers, password } from "./domain.js";
import { startConfirmationWorker } from "./mail.js";

const app = express();
const api = express.Router();
const secret = process.env.JWT_SECRET;
const production = process.env.NODE_ENV === "production";
const cookie = { httpOnly: true, secure: production, sameSite: "strict", path: "/api" };
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 8, fieldSize: 4096 },
});
const fail = (status, message) => {
  throw Object.assign(new Error(message), { status });
};
const authLimit = rateLimit({
  windowMs: 15 * 60000,
  limit: 30,
  message: { error: "Too many attempts. Try again later." },
});
const submissionLimit = rateLimit({
  windowMs: 60000,
  limit: 25,
  message: { error: "Too many submissions. Try again shortly." },
});
if (process.env.TRUST_PROXY_HOPS) app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS));
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        imgSrc: ["'self'", "https:", "data:"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        fontSrc: ["'self'"],
        upgradeInsecureRequests: production ? [] : null,
      },
    },
  }),
);
app.use(express.json({ limit: "350kb" }), cookieParser());
app.use(
  "/api",
  (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      ["cross-site", "same-site"].includes(req.get("Sec-Fetch-Site"))
    ) {
      return next(Object.assign(new Error("Submit this request from the app."), { status: 403 }));
    }
    next();
  },
  api,
);
api.get("/health", (_, res) => res.json({ ready: mongoose.connection.readyState === 1 }));

async function storeImage(file, folder) {
  if (!file) return "";
  const bytes = file.buffer;
  const image =
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
    bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255])) ||
    (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP");
  if (!image) fail(400, "Choose a PNG, JPEG or WebP image.");
  if (!process.env.CLOUDINARY_URL) fail(503, "Image storage is unavailable. Configure Cloudinary.");
  try {
    const result = await new Promise((resolveUpload, reject) => {
      cloudinary.uploader
        .upload_stream({ folder, resource_type: "image" }, (error, data) =>
          error ? reject(error) : resolveUpload(data),
        )
        .end(bytes);
    });
    return result.secure_url;
  } catch {
    fail(502, "Image upload failed. Try again.");
  }
}

function signIn(res, org) {
  res.cookie(
    "eventora_session",
    jwt.sign({}, secret, { subject: String(org._id), expiresIn: "7d", algorithm: "HS256" }),
    { ...cookie, maxAge: 7 * 86400000 },
  );
  res.json({ id: org._id, name: org.name, email: org.email, logo: org.logo });
}
async function requireOrg(req, _, next) {
  let id;
  try {
    id = jwt.verify(req.cookies.eventora_session, secret, { algorithms: ["HS256"] }).sub;
  } catch {
    fail(401, "Sign in to continue.");
  }
  req.org = await Organization.findById(id);
  if (!req.org) fail(401, "Sign in to continue.");
  next();
}
api.post("/auth/signup", authLimit, upload.single("logo"), async (req, res) => {
  const { password: plain, ...data } = organization.parse(req.body);
  if (await Organization.exists({ email: data.email }))
    fail(409, "An organization already uses this email.");
  const logo = await storeImage(req.file, "eventora/organizations");
  const org = await Organization.create({ ...data, logo, passwordHash: await bcrypt.hash(plain, 12) });
  signIn(res, org);
});
api.post("/auth/login", authLimit, async (req, res) => {
  const data = z.object({ email, password }).parse(req.body);
  const org = await Organization.findOne({ email: data.email }).select("+passwordHash");
  if (!org || !(await bcrypt.compare(data.password, org.passwordHash)))
    fail(401, "Incorrect email or password.");
  signIn(res, org);
});
api.post("/auth/logout", (_, res) => res.clearCookie("eventora_session", cookie).sendStatus(204));
api.get("/auth/me", requireOrg, (req, res) =>
  res.json({ id: req.org._id, name: req.org.name, email: req.org.email, logo: req.org.logo }),
);
api.post("/media", requireOrg, authLimit, upload.single("image"), async (req, res) => {
  if (!req.file) fail(400, "Choose an image.");
  res.json({ url: await storeImage(req.file, "eventora/" + req.org.id) });
});

const ownership = (req) => ({ _id: req.params.id, organization: req.org._id });
const ownedEvent = async (req, session) => {
  if (!mongoose.isValidObjectId(req.params.id)) fail(404, "Event not found.");
  const event = await Event.findOne(ownership(req)).session(session ?? null);
  if (!event) fail(404, "Event not found.");
  return event;
};
api.get("/dashboard", requireOrg, async (req, res) => {
  const filter = { organization: req.org._id };
  const [events, recent, totals] = await Promise.all([
    Event.find(filter)
      .select("name category banner start end venue status closed slug count capacity")
      .sort("start")
      .lean(),
    Registration.find(filter)
      .select("code name email ticketName createdAt event")
      .sort("-createdAt")
      .limit(6)
      .lean(),
    Registration.countDocuments(filter),
  ]);
  res.json({ events, recent, totals });
});

api.post("/events", requireOrg, async (req, res) => {
  const data = eventInput.parse(req.body);
  const prefix =
    data.name
      .normalize("NFKD")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase()
      .slice(0, 72)
      .replace(/-$/, "") || "event";
  const event = await Event.create({
    ...data,
    organization: req.org._id,
    slug: prefix + "-" + randomUUID().slice(0, 8),
  });
  res.status(201).json(event);
});
api.get("/events/:id", requireOrg, async (req, res) => res.json(await ownedEvent(req)));
api.put("/events/:id", requireOrg, async (req, res) => {
  const event = await ownedEvent(req);
  const data = eventInput.parse(req.body);
  if (req.body.version !== event.__v) fail(409, "This event has changed. Reload before saving.");
  if (data.capacity < event.count)
    fail(409, "Event capacity cannot be lower than current registrations.");
  for (const [id, count] of Object.entries(event.ticketCounts ?? {})) {
    if (count && !data.tickets.some((ticket) => ticket.id === id && ticket.capacity >= count))
      fail(409, "Keep registered ticket categories and enough seats for their registrations.");
  }
  event.set(data);
  await event.save();
  res.json(event);
});
api.patch("/events/:id/status", requireOrg, async (req, res) => {
  const event = await ownedEvent(req);
  const { action } = z
    .object({ action: z.enum(["publish", "unpublish", "close", "reopen", "cancel"]) })
    .parse(req.body);
  if (action === "publish") event.status = "published";
  if (action === "unpublish") event.status = "draft";
  if (action === "cancel") {
    event.status = "cancelled";
    event.closed = true;
  }
  if (action === "close" || action === "reopen") event.closed = action === "close";
  await event.save();
  res.json(event);
});
api.delete("/events/:id", requireOrg, async (req, res) => {
  await mongoose.connection.transaction(async (session) => {
    const event = await ownedEvent(req, session);
    await Event.deleteOne({ _id: event._id, organization: req.org._id }, { session });
    await Registration.deleteMany({ event: event._id, organization: req.org._id }, { session });
  });
  res.sendStatus(204);
});

api.get("/public", async (req, res) => {
  const { q, category, timing, page } = z
    .object({
      q: z.string().trim().max(100).default(""),
      category: z.string().trim().max(80).default(""),
      timing: z.enum(["upcoming", "past", "all"]).default("upcoming"),
      page: z.coerce.number().int().min(1).max(1000).default(1),
    })
    .parse(req.query);
  const filter = { status: "published" };
  const now = new Date();
  if (timing !== "all") filter.end = timing === "upcoming" ? { $gt: now } : { $lte: now };
  if (category) filter.category = category;
  if (q) {
    const match = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ name: match }, { category: match }, { venue: match }, { organizer: match }];
  }
  const perPage = 12;
  const [events, total, categories] = await Promise.all([
    Event.find(filter)
      .select("slug name category description banner start end mode venue organizer")
      .sort(timing === "past" ? { start: -1, _id: -1 } : { start: 1, _id: 1 })
      .skip((page - 1) * perPage)
      .limit(perPage)
      .lean(),
    Event.countDocuments(filter),
    Event.distinct("category", { status: "published" }),
  ]);
  res.json({ events, total, page, perPage, categories: categories.sort() });
});

api.get("/public/:slug", async (req, res) => {
  const event = await Event.findOne({
    slug: req.params.slug,
    status: { $in: ["published", "cancelled"] },
  })
    .select("-organization -__v -updatedAt -createdAt")
    .lean();
  if (!event) fail(404, "This event page is unavailable.");
  const { ticketCounts, ...page } = event;
  res.json({ ...page, availability: availability(event), formVersion: formVersion(event) });
});
api.post("/public/:slug/register", submissionLimit, async (req, res) => {
  const data = z
    .object({
      ticketId: z.string().uuid(),
      formVersion: z.string().length(64),
      answers: z.record(z.unknown()),
    })
    .parse(req.body);
  const registration = await mongoose.connection.transaction(async (session) => {
    const event = await Event.findOne({ slug: req.params.slug }).session(session);
    if (!event || !["published", "cancelled"].includes(event.status))
      fail(404, "This event page is unavailable.");
    const seats = availability(event.toObject());
    if (seats.reason) fail(409, seats.reason);
    const ticket = seats.tickets.find((item) => item.id === data.ticketId);
    if (!ticket?.remaining) fail(409, "This ticket category has no available seats.");
    // The form signature stays stable while other participants reserve seats.
    if (data.formVersion !== formVersion(event))
      fail(409, "The registration form changed. Reload the page and try again.");
    const answers = parseAnswers(event.fields, data.answers);
    const contactEmail = answers.find(
      (answer) =>
        answer.id === event.fields.find((field) => field.type === "email" && field.required).id,
    ).value;
    const name =
      answers.find(
        (answer) =>
          /^(full |participant )?name$/i.test(answer.label) && typeof answer.value === "string",
      )?.value ||
      answers.find((answer) => answer.type === "text")?.value ||
      contactEmail;
    const phone = answers.find((answer) => answer.type === "phone")?.value || "";
    event.count += 1;
    event.set("ticketCounts", {
      ...event.ticketCounts,
      [ticket.id]: (event.ticketCounts?.[ticket.id] || 0) + 1,
    });
    await event.save({ session });
    const [entry] = await Registration.create(
      [
        {
          event: event._id,
          organization: event.organization,
          code: "EV-" + randomUUID().toUpperCase(),
          ticketId: ticket.id,
          ticketName: ticket.name,
          name,
          email: contactEmail,
          phone,
          answers,
          confirmation: { eventName: event.name, start: event.start, venue: event.venue },
        },
      ],
      { session },
    );
    return entry;
  });
  res.status(201).json({ code: registration.code, ticketName: registration.ticketName });
});

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const csvCell = (value) => {
  const string = Array.isArray(value) ? value.join("; ") : String(value ?? "");
  const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(string) ? "'" + string : string;
  return '"' + safe.replaceAll('"', '""') + '"';
};
api.get("/events/:id/participants", requireOrg, async (req, res) => {
  const event = await ownedEvent(req);
  const query = z
    .object({
      q: z.string().max(150).optional(),
      ticket: z.string().uuid().optional(),
      from: z.string().date().optional(),
      to: z.string().date().optional(),
      page: z.coerce.number().int().min(1).max(100000).default(1),
      format: z.literal("csv").optional(),
    })
    .parse(req.query);
  const filter = { event: event._id, organization: req.org._id };
  if (query.q?.trim()) {
    const regex = new RegExp(escapeRegex(query.q.trim()), "i");
    filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
  }
  if (query.ticket) filter.ticketId = query.ticket;
  if (query.from || query.to) {
    filter.createdAt = {};
    if (query.from) filter.createdAt.$gte = new Date(query.from + "T00:00:00Z");
    if (query.to) filter.createdAt.$lte = new Date(query.to + "T23:59:59.999Z");
  }
  const records = Registration.find(filter).sort({ createdAt: -1, _id: -1 }).lean();
  if (query.format === "csv") {
    res.attachment(event.slug + "-participants.csv").type("text/csv");
    res.write("Registration ID,Name,Email,Phone,Ticket,Registered (UTC),Form answers (JSON)\r\n");
    for await (const row of records.cursor()) {
      if (res.destroyed) break;
      if (
        !res.write(
          [
            row.code,
            row.name,
            row.email,
            row.phone,
            row.ticketName,
            row.createdAt.toISOString(),
            JSON.stringify(row.answers),
          ]
            .map(csvCell)
            .join(",") + "\r\n",
        )
      ) {
        await new Promise((resolveDrain) => {
          const done = () => {
            res.off("drain", done);
            res.off("close", done);
            resolveDrain();
          };
          res.once("drain", done);
          res.once("close", done);
        });
      }
    }
    return res.end();
  }
  const [rows, total] = await Promise.all([
    records.skip((query.page - 1) * 25).limit(25),
    Registration.countDocuments(filter),
  ]);
  res.json({ rows, total });
});

function formVersion(event) {
  return createHash("sha256").update(JSON.stringify(event.fields)).digest("hex");
}
api.use((_, res) => res.status(404).json({ error: "Endpoint not found." }));
const dist = resolve("dist");
if (existsSync(resolve(dist, "index.html"))) {
  app.use(express.static(dist));
  app.get("/{*path}", (_, res) => res.sendFile(resolve(dist, "index.html")));
}
app.use((error, _req, res, _next) => {
  if (res.headersSent) {
    res.destroy();
    return;
  }
  if (error instanceof ZodError)
    return res.status(400).json({
      error: error.issues
        .map((issue) => (issue.path.join(".") || "Input") + ": " + issue.message)
        .join(" "),
    });
  if (error instanceof multer.MulterError)
    return res.status(400).json({ error: "Upload one image up to 5 MB." });
  if (error.code === 11000 || error.name === "VersionError")
    return res
      .status(409)
      .json({ error: "This record already exists or changed. Refresh and try again." });
  if (error.status >= 400 && error.status < 600)
    return res
      .status(error.status)
      .json({ error: error.type === "entity.too.large" ? "Request is too large." : error.message });
  console.error("Request failed:", error.name);
  res.status(500).json({ error: "Something went wrong. Try again." });
});

if (!process.env.MONGODB_URI || !secret || secret.length < 32) {
  console.error("Set MONGODB_URI and JWT_SECRET (at least 32 characters) in .env.");
  process.exit(1);
}
try {
  if (process.env.CLOUDINARY_URL) cloudinary.config(true);
  await mongoose.connect(process.env.MONGODB_URI);
  await Promise.all([Organization.init(), Event.init(), Registration.init()]);
  startConfirmationWorker();
  app.listen(process.env.PORT || 4000, () =>
    console.log("Eventora API ready on port " + (process.env.PORT || 4000)),
  );
} catch (error) {
  console.error("Startup failed:", error.name);
  process.exit(1);
}

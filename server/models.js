import mongoose from "mongoose";

const { Schema, model } = mongoose;
export const Organization = model(
  "Organization",
  new Schema(
    {
      name: String,
      email: { type: String, unique: true },
      phone: String,
      passwordHash: { type: String, select: false },
      logo: String,
      description: String,
    },
    { timestamps: true },
  ),
);
const eventSchema = new Schema(
  {
    organization: { type: Schema.Types.ObjectId, required: true },
    slug: { type: String, unique: true },
    status: { type: String, default: "draft" },
    closed: { type: Boolean, default: false },
    count: { type: Number, default: 0 },
    ticketCounts: { type: Schema.Types.Mixed, default: () => ({}) },
    name: String,
    description: String,
    category: String,
    start: Date,
    end: Date,
    venue: String,
    mode: String,
    organizer: String,
    contact: String,
    banner: String,
    logo: String,
    gallery: [String],
    video: String,
    heading: String,
    highlights: String,
    template: String,
    color: String,
    font: String,
    sections: [Schema.Types.Mixed],
    fields: [Schema.Types.Mixed],
    tickets: [Schema.Types.Mixed],
    capacity: Number,
    opens: Date,
    closes: Date,
  },
  { timestamps: true, optimisticConcurrency: true },
);
eventSchema.index({ organization: 1, start: 1 });
export const Event = model("Event", eventSchema);
const registrationSchema = new Schema(
  {
    event: { type: Schema.Types.ObjectId, required: true },
    organization: { type: Schema.Types.ObjectId, required: true },
    code: { type: String, unique: true },
    ticketId: String,
    ticketName: String,
    name: String,
    email: String,
    phone: String,
    answers: [Schema.Types.Mixed],
    mailStatus: { type: String, default: "pending", select: false },
    attempts: { type: Number, default: 0, select: false },
    nextAttempt: { type: Date, default: Date.now, select: false },
    mailLease: { type: Date, select: false },
    confirmation: { type: Schema.Types.Mixed, select: false },
  },
  { timestamps: true },
);
registrationSchema.index({ event: 1, createdAt: -1 });
registrationSchema.index({ organization: 1, createdAt: -1 });
registrationSchema.index({ mailStatus: 1, nextAttempt: 1 });
export const Registration = model("Registration", registrationSchema);

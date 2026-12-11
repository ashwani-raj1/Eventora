import nodemailer from "nodemailer";
import { Registration } from "./models.js";

export function startConfirmationWorker() {
  if (!process.env.SMTP_URL || !process.env.MAIL_FROM) {
    console.warn("Configure SMTP_URL and MAIL_FROM to deliver queued confirmation emails.");
    return;
  }
  const transport = nodemailer.createTransport(process.env.SMTP_URL, {
    connectionTimeout: 15000,
    socketTimeout: 30000,
  });
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      const now = new Date();
      const registration = await Registration.findOneAndUpdate(
        {
          mailStatus: "pending",
          nextAttempt: { $lte: now },
          $or: [{ mailLease: { $exists: false } }, { mailLease: { $lt: now } }],
        },
        { $set: { mailLease: new Date(Date.now() + 120000) }, $inc: { attempts: 1 } },
        { new: true },
      )
        .select("+confirmation +attempts")
        .lean();
      if (!registration) return;
      const { eventName, start, venue } = registration.confirmation;
      try {
        await transport.sendMail({
          from: process.env.MAIL_FROM,
          to: registration.email,
          subject: "Registration confirmed: " + eventName,
          text: [
            "Your registration is confirmed.",
            "",
            eventName,
            new Date(start).toUTCString(),
            venue,
            "Ticket: " + registration.ticketName,
            "Registration ID: " + registration.code,
          ].join("\n"),
        });
        await Registration.updateOne(
          { _id: registration._id, attempts: registration.attempts },
          { $set: { mailStatus: "sent" }, $unset: { mailLease: 1 } },
        );
      } catch {
        await Registration.updateOne(
          { _id: registration._id, attempts: registration.attempts },
          {
            $set: {
              nextAttempt: new Date(
                Date.now() + Math.min(3600, 30 * 2 ** Math.min(registration.attempts, 8)) * 1000,
              ),
            },
            $unset: { mailLease: 1 },
          },
        );
        console.warn("Confirmation email delivery failed and has been queued for retry.");
      }
    } catch {
      console.error("Confirmation worker could not process the queue.");
    } finally {
      running = false;
    }
  };
  setInterval(run, 5000).unref();
  void run();
}

import React, { useEffect, useState } from "react";
import { ArrowRight, CalendarDays, Check, Clock3, MapPin, Ticket, Users } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { api, dateLabel, timeLabel, useData } from "./data";
import { eventStockPhoto, isSampleEvent } from "./eventPhotos";
import { ErrorBox, Field, Loading } from "./ui";
import { registrationDeadline, registrationReason } from "../server/availability.js";
import { VisitorNav } from "./discover";

const inputTypes = { phone: "tel", text: "text", email: "email", number: "number", date: "date" };
function Answer({ field, value, change }) {
  const { type, label, required, options, id } = field;
  const title = label + (required ? " *" : "");
  if (type === "checkbox" || type === "radio") {
    return (
      <fieldset className="choices">
        <legend>{title}</legend>
        {options.map((option) => (
          <label key={option}>
            <input
              type={type}
              name={id}
              required={type === "radio" && required}
              checked={type === "radio" ? value === option : (value || []).includes(option)}
              onChange={(event) =>
                change(
                  type === "radio"
                    ? option
                    : event.target.checked
                      ? [...(value || []), option]
                      : value.filter((item) => item !== option),
                )
              }
            />
            {option}
          </label>
        ))}
      </fieldset>
    );
  }
  return (
    <Field label={title}>
      {type === "textarea" ? (
        <textarea
          required={required}
          maxLength={4000}
          value={value || ""}
          onChange={(event) => change(event.target.value)}
        />
      ) : type === "select" ? (
        <select required={required} value={value || ""} onChange={(event) => change(event.target.value)}>
          <option value="">Choose an option</option>
          {options.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      ) : (
        <input
          required={required}
          type={inputTypes[type]}
          step={type === "number" ? "any" : undefined}
          pattern={type === "phone" ? "\\+?[0-9 \\(\\)\\-]{7,24}" : undefined}
          maxLength={type === "email" ? 254 : 500}
          value={value || ""}
          onChange={(event) => change(event.target.value)}
        />
      )}
    </Field>
  );
}

function RegistrationForm({ event, preview, reason }) {
  const [answers, setAnswers] = useState({});
  const [ticketId, setTicket] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const seats = event.availability;
  async function submit(formEvent) {
    formEvent.preventDefault();
    if (preview || busy || registrationReason(event, seats?.remaining)) return;
    const missing = event.fields.find(
      (field) =>
        field.required &&
        (field.type === "checkbox"
          ? !answers[field.id]?.length
          : !String(answers[field.id] ?? "").trim()),
    );
    if (missing) return setError(missing.label + " is required.");
    setError("");
    setBusy(true);
    try {
      setReceipt(
        await api("/public/" + event.slug + "/register", {
          method: "POST",
          body: { ticketId, answers, formVersion: event.formVersion },
        }),
      );
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  if (receipt)
    return (
      <section className="signup-panel" id="registration" aria-live="polite">
        <span className="confirmation-mark">
          <Check />
        </span>
        <h2>Registration confirmed</h2>
        <p>You're registered for {event.name}.</p>
        <p>{receipt.ticketName}</p>
        <strong className="reference">{receipt.code}</strong>
      </section>
    );
  return (
    <section className="signup-panel" id="registration">
      <h2>Register for this event</h2>
      <p aria-live="polite">
        {preview ? "Preview mode" : reason || seats?.remaining + " seats available"}
      </p>
      {(preview || !reason) && (
        <form className="stack" onSubmit={submit}>
          <Field label="Ticket category *">
            <select
              required
              value={ticketId}
              onChange={(formEvent) => setTicket(formEvent.target.value)}
            >
              <option value="">Select a free ticket</option>
              {(seats?.tickets || event.tickets).map((ticket) => (
                <option key={ticket.id} value={ticket.id} disabled={ticket.remaining === 0}>
                  {ticket.name} - {ticket.remaining ?? ticket.capacity} left
                </option>
              ))}
            </select>
          </Field>
          {event.fields.map((field) => (
            <Answer
              key={field.id}
              field={field}
              value={answers[field.id]}
              change={(value) => setAnswers((previous) => ({ ...previous, [field.id]: value }))}
            />
          ))}
          <ErrorBox>{error}</ErrorBox>
          <button className="button primary" disabled={preview || busy}>
            {busy ? "Registering..." : "Confirm free registration"}
            <ArrowRight size={17} />
          </button>
        </form>
      )}
    </section>
  );
}

function Countdown({ target, now, label }) {
  const seconds = Math.max(0, Math.ceil((target - now) / 1000));
  const cells = [
    ["Days", Math.floor(seconds / 86400)],
    ["Hours", Math.floor(seconds / 3600) % 24],
    ["Minutes", Math.floor(seconds / 60) % 60],
    ["Seconds", seconds % 60],
  ];
  return (
    <div className="event-countdown">
      <strong>
        <Clock3 size={16} />
        {label}
      </strong>
      <div className="countdown-cells" role="timer" aria-label={label}>
        {cells.map(([unit, value]) => (
          <div key={unit}>
            <b>{String(value).padStart(2, "0")}</b>
            <small>{unit}</small>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Landing({ event, preview = false }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const finishes = new Date(event.end).getTime();
    if (event.status === "cancelled" || !Number.isFinite(finishes) || finishes <= Date.now()) return;
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= finishes) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [event.end, event.status]);
  const photoTrail = event.template === "Photo Trail";
  const photos = (event.gallery ?? []).filter(Boolean);
  const suppliedCover = event.banner || (photoTrail ? photos[0] : "");
  const cover = suppliedCover || (isSampleEvent(event) ? eventStockPhoto(event, 1440) : "");
  const templateClass = photoTrail ? "photo-trail" : event.template?.toLowerCase();
  const start = new Date(event.start).getTime();
  const end = new Date(event.end).getTime();
  const deadline = registrationDeadline(event);
  const remaining = event.availability?.remaining ?? event.capacity;
  const reason = registrationReason(event, remaining, now);
  const accepting = preview || !reason;
  const eventStatus =
    event.status === "cancelled"
      ? "Cancelled"
      : now >= end
        ? "Event ended"
        : now >= start
          ? "In progress"
          : "Upcoming";
  const showCountdown = eventStatus === "Upcoming" && Number.isFinite(start);
  const deadlineLabel = Number.isFinite(deadline)
    ? dateLabel(deadline) + " � " + timeLabel(deadline)
    : "To be announced";
  return (
    <article
      className={"landing visitor-event " + templateClass + " font-" + event.font?.toLowerCase()}
      style={{ "--event-accent": event.color }}
    >
      {!preview && <VisitorNav />}
      <header className={"landing-hero" + (photoTrail && cover ? " has-cover" : "")}>
        {cover && (
          <img
            key={cover}
            className="landing-banner"
            src={cover}
            alt={suppliedCover && photoTrail ? event.name + " cover" : ""}
            referrerPolicy="no-referrer"
            onError={(error) => {
              const image = error.currentTarget;
              const fallback = eventStockPhoto(event, 1440, { categoryOnly: true });
              if (!suppliedCover && image.src !== fallback) image.src = fallback;
              else {
                image.hidden = true;
                image.closest(".landing-hero")?.classList.remove("has-cover");
              }
            }}
          />
        )}
        <div className="landing-hero-content">
          {event.logo && <img className="landing-logo" src={event.logo} alt="Event logo" />}
          <span className="event-category">
            {event.status === "cancelled" ? "Event cancelled" : event.category}
          </span>
          <h1>{event.heading || event.name || "Your event title"}</h1>
          <p>{event.description || "Your event description will appear here."}</p>
          {accepting && (
            <a className="button event-cta" href="#registration">
              <Ticket size={17} /> Get free tickets
            </a>
          )}
        </div>
      </header>
      <div className="event-fact-strip">
        <div>
          <CalendarDays size={19} />
          <span>
            <small>Starts</small>
            <strong>
              {dateLabel(event.start)} � {timeLabel(event.start)}
            </strong>
          </span>
        </div>
        <div>
          <MapPin size={19} />
          <span>
            <small>{event.mode || "Location"}</small>
            <strong>{event.venue || "To be announced"}</strong>
          </span>
        </div>
        <div>
          <Users size={19} />
          <span>
            <small>Organized by</small>
            <strong>{event.organizer}</strong>
          </span>
        </div>
      </div>
      <div className="landing-content">
        <div className="visitor-story">
          {event.highlights && (
            <section className="content-section">
              <h2>Highlights</h2>
              <p>{event.highlights}</p>
            </section>
          )}
          {event.sections
            .filter((section) => section.body || section.image || section.type === "About the Event")
            .map((section) => (
              <section
                className={
                  "content-section" + (photoTrail && section.image ? " trail-section-image" : "")
                }
                key={section.id}
              >
                <h2>{section.title || section.type}</h2>
                {section.type === "Event Schedule" && section.body ? (
                  <ol className="agenda-list">
                    {section.body
                      .split(/\r?\n/)
                      .map((line) => line.trim())
                      .filter(Boolean)
                      .map((line, index) => (
                        <li key={index}>{line}</li>
                      ))}
                  </ol>
                ) : (
                  <p>{section.body || (section.type === "About the Event" ? event.description : "")}</p>
                )}
                {section.image && <img src={section.image} alt={section.title} loading="lazy" />}
              </section>
            ))}
          {(photos.length > 0 || event.video) && (
            <section className="content-section">
              <h2>{photoTrail && photos.length ? "Photo Trail" : "Event media"}</h2>
              {photos.length > 0 && (
                <div className={photoTrail ? "gallery trail-gallery" : "gallery"}>
                  {photos.map((url, index) => (
                    <img src={url} key={index} alt={"Event photo " + (index + 1)} loading="lazy" />
                  ))}
                </div>
              )}
              {event.video && /^https?:\/\//i.test(event.video) && (
                <a href={event.video} target="_blank" rel="noreferrer">
                  Watch promotional video <ArrowRight size={15} />
                </a>
              )}
            </section>
          )}
          <section className="content-section">
            <h2>Event details</h2>
            <p>
              {event.mode} � {event.venue}
            </p>
            <p>
              {dateLabel(event.start)} {timeLabel(event.start)} to {dateLabel(event.end)}{" "}
              {timeLabel(event.end)}
            </p>
            <p>Organized by {event.organizer}</p>
            <p>{event.contact}</p>
          </section>
        </div>
        <aside className="visitor-booking" aria-label="Event registration">
          <section className="signup-panel event-registration-summary">
            <div className="event-status-line">
              <span>
                <Ticket size={18} /> Free admission
              </span>
              <span>{eventStatus}</span>
            </div>
            {showCountdown && <Countdown label="Event starts in" target={start} now={now} />}
            {showCountdown && accepting && deadline < start && deadline > now && (
              <Countdown label="Registration closes in" target={deadline} now={now} />
            )}
            <div className="deadline-info">
              <small>Registration deadline</small>
              <strong>{deadlineLabel}</strong>
            </div>
            {reason === "Registration opens soon." && (
              <p>
                Opens {dateLabel(event.opens)} at {timeLabel(event.opens)}.
              </p>
            )}
            <ul className="visitor-tickets">
              {(event.availability?.tickets ?? event.tickets).map((ticket) => (
                <li key={ticket.id}>
                  <span>{ticket.name}</span>
                  <small>{ticket.remaining ?? ticket.capacity} seats</small>
                </li>
              ))}
            </ul>
            {!accepting && !preview && (
              <p className="closed-note" aria-live="polite">
                {reason}
              </p>
            )}
          </section>
          <RegistrationForm event={event} preview={preview} reason={reason} />
        </aside>
      </div>
    </article>
  );
}

export default function PublicEvent() {
  const { slug } = useParams();
  const { data, error, loading, refresh } = useData("/public/" + slug);
  if (loading) return <Loading />;
  if (error)
    return (
      <main className="public-error">
        <ErrorBox>{error}</ErrorBox>
        <Link className="button" to="/discover">
          Browse events
        </Link>
        <button className="button" onClick={refresh}>
          Try again
        </button>
      </main>
    );
  return (
    <main>
      <Landing key={data.slug} event={data} />
    </main>
  );
}

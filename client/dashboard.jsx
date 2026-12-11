import React, { useState } from "react";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clipboard,
  Download,
  ExternalLink,
  MapPin,
  Pencil,
  Plus,
  Search,
  Ticket,
  Trash2,
  Users,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, dateLabel, timeLabel, useData } from "./data";
import { Empty, ErrorBox, Field, Loading } from "./ui";
import { eventStockPhoto } from "./eventPhotos";

function EventPhoto({ event, hero = false }) {
  const width = hero ? 1400 : 560;
  const stock = eventStockPhoto(event, width);
  const categoryPhoto = eventStockPhoto(event, width, { categoryOnly: true });
  return (
    <img
      className={hero ? "feature-photo" : undefined}
      src={event?.banner || stock}
      alt=""
      loading={hero ? "eager" : "lazy"}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={(error) => {
        const image = error.currentTarget;
        if (image.src === event?.banner) image.src = stock;
        else if (image.src === stock && stock !== categoryPhoto) image.src = categoryPhoto;
        else image.style.visibility = "hidden";
      }}
    />
  );
}

function Stat({ icon: Icon, label, value, tone }) {
  return (
    <div className="stat panel">
      <span className={"stat-icon " + tone}>
        <Icon size={21} />
      </span>
      <span className="stat-label">{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
function Badge({ status }) {
  return (
    <span className={"badge " + status}>
      <i />
      {status}
    </span>
  );
}
function EventList({ events, query }) {
  if (!events.length)
    return (
      <Empty icon={CalendarDays} title={query ? "No matching events" : "No events here yet"}>
        {!query && (
          <Link to="/events/new" className="button primary">
            <Plus size={17} /> Create event
          </Link>
        )}
      </Empty>
    );
  return (
    <div className="event-list photo-event-grid">
      {events.map((event) => (
        <Link className="photo-event-card" key={event._id} to={"/events/" + event._id}>
          <div className="event-card-media">
            <EventPhoto event={event} />
            <Badge status={event.status} />
          </div>
          <div className="event-card-body">
            <span className="event-card-date">
              <CalendarDays size={14} />
              {dateLabel(event.start)}
            </span>
            <strong>{event.name}</strong>
            <div className="event-card-footer">
              <span>{event.category}</span>
              <span>
                <Users size={14} /> {event.count}
              </span>
              <ArrowRight size={17} className="event-card-arrow" />
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}

export function Dashboard({ org, all = false }) {
  const { data, error, loading, refresh } = useData("/dashboard");
  const [tab, setTab] = useState("Upcoming");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  if (loading) return <Loading />;
  if (error)
    return (
      <>
        <ErrorBox>{error}</ErrorBox>
        <button className="button" onClick={refresh}>
          Try again
        </button>
      </>
    );
  const now = new Date();
  const first = org.name.trim().split(/\s+/)[0];
  const active = data.events.filter(
    (event) => event.status === "published" && new Date(event.end) >= now,
  );
  const visible = data.events.filter(
    (event) =>
      (all || (tab === "Past") === new Date(event.end) < now) &&
      event.name.toLowerCase().includes(query.toLowerCase()),
  );
  const perPage = all ? 12 : 6;
  const totalPages = Math.max(1, Math.ceil(visible.length / perPage));
  const currentPage = Math.min(page, totalPages);
  const firstResult = (currentPage - 1) * perPage;
  const nextEvent = active.find((event) => new Date(event.start) > now);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{all ? "Events" : "Welcome, " + first}</h1>
          <p>{all ? org.name + " event library" : dateLabel(now)}</p>
        </div>
        <Link to="/events/new" className="button primary">
          <Plus size={19} /> Create event
        </Link>
      </div>
      {!all && (
        <>
          <section className="dashboard-hero photo-feature">
            <EventPhoto event={nextEvent} hero />
            <div className="feature-copy">
              {nextEvent && (
                <span className="hero-pill">
                  <CalendarDays size={15} /> Next up
                </span>
              )}
              <h2>{nextEvent?.name ?? "Ready to host your next event?"}</h2>
              <p>
                {nextEvent
                  ? [dateLabel(nextEvent.start), nextEvent.venue].filter(Boolean).join(" � ")
                  : "Publish an event page and open free registration."}
              </p>
              <Link
                to={nextEvent ? "/events/" + nextEvent._id : "/events/new"}
                className="button hero-button"
              >
                {nextEvent ? "Manage event" : "Create an event"} <ArrowRight size={17} />
              </Link>
            </div>
          </section>
          <div className="stats-grid">
            <Stat icon={CalendarDays} label="Total events" value={data.events.length} tone="purple" />
            <Stat icon={Activity} label="Active events" value={active.length} tone="mint" />
            <Stat icon={Users} label="Total registrations" value={data.totals} tone="blue" />
          </div>
        </>
      )}
      <div className={all ? "event-library" : "dashboard-grid"}>
        <section className="panel">
          <header className="panel-heading">
            <div>
              <h2>{all ? "All events" : "Your events"}</h2>
              <p>View and manage your event pages.</p>
            </div>
            {!all && (
              <Link className="text-link" to="/events">
                View all <ArrowRight size={15} />
              </Link>
            )}
          </header>
          {all ? (
            <div className="panel-controls">
              <label className="search">
                <Search size={17} />
                <input
                  placeholder="Search events"
                  aria-label="Search events"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                />
              </label>
            </div>
          ) : (
            <div className="tabs">
              {["Upcoming", "Past"].map((name) => (
                <button
                  key={name}
                  className={tab === name ? "selected" : ""}
                  onClick={() => {
                    setTab(name);
                    setPage(1);
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
          <EventList events={visible.slice(firstResult, firstResult + perPage)} query={query} />
          {totalPages > 1 && (
            <nav className="pagination event-pagination" aria-label="Event pages">
              <span>
                {firstResult + 1}-{Math.min(firstResult + perPage, visible.length)} of {visible.length}{" "}
                events
              </span>
              <button
                className="icon-button"
                aria-label="Previous events"
                disabled={currentPage === 1}
                onClick={() => setPage(currentPage - 1)}
              >
                <ChevronLeft size={17} />
              </button>
              <button
                className="icon-button"
                aria-label="Next events"
                disabled={currentPage === totalPages}
                onClick={() => setPage(currentPage + 1)}
              >
                <ChevronRight size={17} />
              </button>
            </nav>
          )}
        </section>
        {!all && (
          <section className="panel">
            <header className="panel-heading">
              <div>
                <h2>Recent registrations</h2>
                <p>The latest participants across your events.</p>
              </div>
            </header>
            {!data.recent.length ? (
              <Empty icon={Users} title="No registrations yet">
                <p>New sign-ups will appear here.</p>
              </Empty>
            ) : (
              data.recent.map((row) => (
                <Link className="recent-row" key={row._id} to={"/events/" + row.event}>
                  <span className="avatar">{row.name.slice(0, 1).toUpperCase()}</span>
                  <span>
                    <strong>{row.name}</strong>
                    <small>{row.ticketName}</small>
                  </span>
                  <small>{dateLabel(row.createdAt)}</small>
                </Link>
              ))
            )}
          </section>
        )}
      </div>
    </>
  );
}

const initialFilters = { q: "", ticket: "", from: "", to: "" };
function Participants({ event }) {
  const [inputs, setInputs] = useState(initialFilters);
  const [filters, setFilters] = useState(initialFilters);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  const base = "/events/" + event._id + "/participants?";
  const { data, error, loading, refresh } = useData(
    base + new URLSearchParams([...params, ["page", page]]),
  );
  const field = (key, label, type) => (
    <Field label={label}>
      <input
        type={type}
        value={inputs[key]}
        onChange={(e) => setInputs((old) => ({ ...old, [key]: e.target.value }))}
      />
    </Field>
  );
  return (
    <section className="panel participants">
      <header className="panel-heading">
        <div>
          <h2>Participants</h2>
          <p>Search, filter and export registrations.</p>
        </div>
        <a href={"/api" + base + new URLSearchParams([...params, ["format", "csv"]])} className="button">
          <Download size={16} /> Export CSV
        </a>
      </header>
      <form
        className="filter-grid"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setFilters(inputs);
        }}
      >
        {field("q", "Name, email or phone", "search")}
        <Field label="Ticket category">
          <select
            value={inputs.ticket}
            onChange={(e) => setInputs((old) => ({ ...old, ticket: e.target.value }))}
          >
            <option value="">All tickets</option>
            {event.tickets.map((ticket) => (
              <option key={ticket.id} value={ticket.id}>
                {ticket.name}
              </option>
            ))}
          </select>
        </Field>
        {field("from", "From (UTC)", "date")}
        {field("to", "To (UTC)", "date")}
        <button className="button primary">
          <Search size={16} /> Filter
        </button>
        <button
          className="button"
          type="button"
          onClick={() => {
            setPage(1);
            setInputs(initialFilters);
            setFilters(initialFilters);
          }}
        >
          Clear
        </button>
      </form>
      {loading ? (
        <Loading />
      ) : error ? (
        <div className="panel-controls">
          <ErrorBox>{error}</ErrorBox>
          <button className="button" onClick={refresh}>
            Retry
          </button>
        </div>
      ) : !data?.rows.length ? (
        <Empty icon={Users} title="No participants found" />
      ) : (
        <>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Ticket</th>
                  <th>Registered</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row._id}>
                    <td>{row.name}</td>
                    <td>{row.email}</td>
                    <td>{row.ticketName}</td>
                    <td>{dateLabel(row.createdAt)}</td>
                    <td>
                      <button className="text-link" onClick={() => setSelected(row)}>
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pagination">
            <span>{data.total} results</span>
            <button
              className="icon-button"
              aria-label="Previous page"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft size={17} />
            </button>
            <span>Page {page}</span>
            <button
              className="icon-button"
              aria-label="Next page"
              disabled={page * 25 >= data.total}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </>
      )}
      {selected && (
        <div className="dialog-backdrop" onClick={() => setSelected(null)}>
          <dialog
            open
            className="panel dialog"
            aria-label="Participant details"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Escape") setSelected(null);
            }}
          >
            <h2>{selected.name}</h2>
            <p className="reference">{selected.code}</p>
            <p>
              {selected.ticketName} � {dateLabel(selected.createdAt)}
            </p>
            <dl>
              {selected.answers.map((answer) => (
                <React.Fragment key={answer.id}>
                  <dt>{answer.label}</dt>
                  <dd>{Array.isArray(answer.value) ? answer.value.join(", ") : answer.value}</dd>
                </React.Fragment>
              ))}
            </dl>
            <button autoFocus className="button" onClick={() => setSelected(null)}>
              Close
            </button>
          </dialog>
        </div>
      )}
    </section>
  );
}

export function EventDetail() {
  const { id } = useParams();
  const { data: event, error, loading, refresh } = useData("/events/" + id);
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const navigate = useNavigate();
  if (loading) return <Loading />;
  if (error) return <ErrorBox>{error}</ErrorBox>;
  const remaining = Math.max(
    0,
    Math.min(
      event.capacity - event.count,
      event.tickets.reduce(
        (sum, ticket) => sum + Math.max(0, ticket.capacity - (event.ticketCounts?.[ticket.id] || 0)),
        0,
      ),
    ),
  );
  const publicPath = "/event/" + event.slug;
  async function action(value) {
    if (
      value === "delete" &&
      !window.confirm("Permanently delete this event and all its registrations?")
    )
      return;
    if (value === "cancel" && !window.confirm("Cancel this event and close registration?")) return;
    setActionError("");
    setBusy(true);
    try {
      if (value === "delete") {
        await api("/events/" + id, { method: "DELETE" });
        navigate("/events");
      } else {
        await api("/events/" + id + "/status", { method: "PATCH", body: { action: value } });
        refresh();
      }
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Link className="back-link" to="/events">
        <ArrowLeft size={16} /> Back to events
      </Link>
      <div className="page-heading">
        <div>
          <div className="row wrap">
            <h1>{event.name}</h1>
            <Badge status={event.status} />
          </div>
          <p className="row wrap">
            <CalendarDays size={16} />
            {dateLabel(event.start)} � {timeLabel(event.start)} <MapPin size={16} />
            {event.venue}
          </p>
        </div>
        <Link className="button primary" to={"/events/" + id + "/edit"}>
          <Pencil size={16} /> Edit event
        </Link>
      </div>
      <section className="panel manage-panel">
        <div className="panel-heading">
          <div>
            <h2>Publishing and registration</h2>
            <p>
              {event.closed
                ? "Registration closed by organizer."
                : "Registration window: " + dateLabel(event.opens) + " - " + dateLabel(event.closes)}
            </p>
          </div>
        </div>
        <div className="manage-body stack">
          <ErrorBox>{actionError}</ErrorBox>
          {event.status !== "draft" && (
            <div className="share-box">
              <input
                aria-label="Public event link"
                readOnly
                value={location.origin + publicPath}
                onFocus={(e) => e.target.select()}
              />
              <button
                className="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(location.origin + publicPath);
                    setCopied(true);
                  } catch {
                    setActionError("Select the public link and copy it manually.");
                  }
                }}
              >
                <Clipboard size={16} />
                {copied ? "Copied" : "Copy link"}
              </button>
              <a href={publicPath} className="button" target="_blank" rel="noreferrer">
                <ExternalLink size={16} /> Open page
              </a>
            </div>
          )}
          <div className="row wrap">
            <button
              className="button"
              disabled={busy}
              onClick={() => action(event.status === "published" ? "unpublish" : "publish")}
            >
              {event.status === "published" ? "Unpublish" : "Publish event"}
            </button>
            <button
              className="button"
              disabled={busy || event.status === "cancelled"}
              onClick={() => action(event.closed ? "reopen" : "close")}
            >
              {event.closed ? "Reopen registrations" : "Close registrations"}
            </button>
            <button
              className="button danger"
              disabled={busy || event.status === "cancelled"}
              onClick={() => action("cancel")}
            >
              Cancel event
            </button>
            <button className="button danger" disabled={busy} onClick={() => action("delete")}>
              <Trash2 size={16} /> Delete event
            </button>
          </div>
        </div>
      </section>
      <div className="stats-grid">
        <Stat icon={Users} label="Total registrations" value={event.count} tone="purple" />
        <Stat icon={Ticket} label="Remaining seats" value={remaining} tone="mint" />
        <Stat icon={Activity} label="Event capacity" value={event.capacity} tone="blue" />
      </div>
      <section className="panel category-panel">
        <header className="panel-heading">
          <div>
            <h2>Ticket categories</h2>
            <p>Registrations and remaining seats by category.</p>
          </div>
        </header>
        {event.tickets.map((ticket) => {
          const taken = event.ticketCounts?.[ticket.id] || 0;
          return (
            <div className="ticket-stats" key={ticket.id}>
              <strong>{ticket.name}</strong>
              <progress max={ticket.capacity} value={taken} />
              <span>
                {taken} / {ticket.capacity} registered � {Math.min(remaining, ticket.capacity - taken)}{" "}
                left
              </span>
            </div>
          );
        })}
      </section>
      <Participants event={event} />
    </>
  );
}

import React, { useState } from "react";
import { ArrowRight, CalendarDays, MapPin, Search, Ticket } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { dateLabel, timeLabel, useData } from "./data";
import { eventStockPhoto } from "./eventPhotos";
import { Empty, ErrorBox, Loading } from "./ui";

export function VisitorNav() {
  return (
    <nav className="visitor-nav" aria-label="Visitor navigation">
      <Link to="/discover" className="brand">
        <span>
          <Ticket size={22} />
        </span>
        Eventora<span className="brand-dot">.</span>
      </Link>
      <div>
        <Link to="/discover">Explore events</Link>
        <Link to="/login" className="button">
          Organizer sign in
        </Link>
      </div>
    </nav>
  );
}

function DiscoveryCard({ event }) {
  const stock = eventStockPhoto(event, 640);
  return (
    <Link className="discovery-card" to={"/event/" + event.slug}>
      <div className="discovery-photo">
        <img
          src={event.banner || stock}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={(error) => {
            const image = error.currentTarget;
            if (image.src !== stock) image.src = stock;
            else image.hidden = true;
          }}
        />
        <span>{event.category}</span>
      </div>
      <div className="discovery-card-content">
        <span className="discovery-date">
          <CalendarDays size={15} />
          {dateLabel(event.start)} � {timeLabel(event.start)}
        </span>
        <h2>{event.name}</h2>
        <p>{event.description}</p>
        <div className="discovery-card-footer">
          <span>
            <MapPin size={16} />
            {event.venue || event.mode}
          </span>
          <ArrowRight size={19} />
        </div>
      </div>
    </Link>
  );
}

function Filters({ params, categories, apply }) {
  const [query, setQuery] = useState(params.get("q") ?? "");
  return (
    <form
      className="discovery-filters"
      onSubmit={(event) => {
        event.preventDefault();
        apply({ q: query.trim() });
      }}
    >
      <label className="discovery-search">
        <Search size={19} />
        <input
          aria-label="Search events"
          placeholder="Search by event, venue, or organizer"
          value={query}
          maxLength={100}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <select
        aria-label="Category"
        value={params.get("category") ?? ""}
        onChange={(event) => apply({ category: event.target.value })}
      >
        <option value="">All categories</option>
        {categories.map((category) => (
          <option key={category}>{category}</option>
        ))}
      </select>
      <select
        aria-label="Event date"
        value={params.get("timing") ?? "upcoming"}
        onChange={(event) => apply({ timing: event.target.value })}
      >
        <option value="upcoming">Upcoming</option>
        <option value="past">Past</option>
        <option value="all">All dates</option>
      </select>
      <button className="button primary" type="submit">
        Search
      </button>
    </form>
  );
}

export default function Discover() {
  const [params, setParams] = useSearchParams();
  const rawPage = Number(params.get("page") || 1);
  const page = Number.isInteger(rawPage) ? Math.min(1000, Math.max(1, rawPage)) : 1;
  const query = new URLSearchParams({
    q: (params.get("q") ?? "").slice(0, 100),
    category: (params.get("category") ?? "").slice(0, 80),
    timing: ["upcoming", "past", "all"].includes(params.get("timing"))
      ? params.get("timing")
      : "upcoming",
    page: String(page),
  });
  const { data, error, loading, refresh } = useData("/public?" + query.toString());
  function apply(patch) {
    const next = new URLSearchParams(params);
    next.delete("page");
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, String(value));
      else next.delete(key);
    }
    setParams(next);
  }
  const currentCategory = params.get("category");
  const categories = [
    ...new Set([...(data?.categories ?? []), ...(currentCategory ? [currentCategory] : [])]),
  ];
  return (
    <div className="discover">
      <VisitorNav />
      <main className="discover-main">
        <header className="discover-hero">
          <div>
            <h1>Find your next event.</h1>
            <p>Browse talks, workshops, and meetups with free registration.</p>
          </div>
          <CalendarDays className="discover-hero-icon" size={160} strokeWidth={1} aria-hidden="true" />
        </header>
        <Filters key={params.get("q") ?? ""} params={params} categories={categories} apply={apply} />
        {loading ? (
          <Loading />
        ) : error ? (
          <div className="stack">
            <ErrorBox>{error}</ErrorBox>
            <button className="button" onClick={refresh}>
              Try again
            </button>
          </div>
        ) : (
          <>
            <p className="discovery-results" role="status">
              {data.total} {data.total === 1 ? "event" : "events"}
            </p>
            {data.events.length ? (
              <div className="discovery-grid">
                {data.events.map((event) => (
                  <DiscoveryCard key={event.slug} event={event} />
                ))}
              </div>
            ) : (
              <Empty icon={CalendarDays} title="No events found">
                <p>Try a different search or date filter.</p>
              </Empty>
            )}
            {(data.total > data.perPage || page > 1) && (
              <nav className="discovery-pagination" aria-label="Event results pages">
                <button
                  className="button"
                  disabled={page === 1}
                  onClick={() => apply({ page: page - 1 })}
                >
                  Previous
                </button>
                <span>Page {page}</span>
                <button
                  className="button"
                  disabled={page * data.perPage >= data.total || page === 1000}
                  onClick={() => apply({ page: page + 1 })}
                >
                  Next
                </button>
              </nav>
            )}
          </>
        )}
      </main>
    </div>
  );
}

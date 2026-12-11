import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  NavLink,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  ArrowDownRight,
  ArrowRight,
  CalendarDays,
  LayoutDashboard,
  LogOut,
  Plus,
  Ticket,
} from "lucide-react";
import { api } from "./data";
import { ErrorBox, Field, Loading } from "./ui";
import { CreateEvent, EditEvent } from "./editor";
import { Dashboard, EventDetail } from "./dashboard";
import PublicEvent from "./landing";
import Discover from "./discover";
import "./style.css";
import "./redesign.css";
import "./visitor.css";

function Brand() {
  return (
    <Link className="brand" to="/">
      <span>
        <Ticket size={23} />
      </span>
      Eventora<span className="brand-dot">.</span>
    </Link>
  );
}

function Auth({ signup = false, onSession }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.target);
    if (signup && !form.get("logo")?.size) form.delete("logo");
    setBusy(true);
    setError("");
    try {
      const org = await api("/auth/" + (signup ? "signup" : "login"), {
        method: "POST",
        body: signup ? form : Object.fromEntries(form),
      });
      onSession(org);
      navigate("/");
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-layout">
      <section className="auth-visual">
        <Brand />
        <div className="auth-art" aria-hidden="true">
          <Ticket size={90} />
          <ArrowDownRight size={44} />
        </div>
        <div>
          <h1>Great events start here.</h1>
          <p>Build your event page, open free registration and manage your guests from one workspace.</p>
        </div>
      </section>
      <section className="auth-main">
        <div className="auth-mobile">
          <Brand />
        </div>
        <form className="auth-form stack" onSubmit={submit}>
          <div>
            <h1>{signup ? "Create your workspace" : "Welcome back"}</h1>
            <p>
              {signup
                ? "Set up your organization to create your first event."
                : "Sign in to manage your organization's events."}
            </p>
          </div>
          {signup && (
            <Field label="Organization name">
              <input name="name" autoComplete="organization" required maxLength={180} />
            </Field>
          )}
          <Field label="Email address">
            <input
              name="email"
              autoComplete="email"
              type="email"
              required
              maxLength={254}
              placeholder="you@organization.com"
            />
          </Field>
          {signup && (
            <Field label="Phone number">
              <input
                name="phone"
                autoComplete="tel"
                type="tel"
                required
                pattern="\+?[0-9 \(\)\-]{7,24}"
              />
            </Field>
          )}
          <Field label="Password">
            <input
              name="password"
              type="password"
              autoComplete={signup ? "new-password" : "current-password"}
              required
              minLength={8}
              maxLength={72}
            />
          </Field>
          {signup && (
            <>
              <Field label="Organization description">
                <textarea name="description" required maxLength={3000} />
              </Field>
              <Field label="Organization logo">
                <input type="file" name="logo" accept="image/png,image/jpeg,image/webp" />
              </Field>
            </>
          )}
          <ErrorBox>{error}</ErrorBox>
          <button className="button primary" disabled={busy}>
            {busy ? "Please wait..." : signup ? "Create account" : "Sign in"}
            <ArrowRight size={18} />
          </button>
          <p>
            {signup ? "Already have an account? " : "New to Eventora? "}
            <Link className="text-link" to={signup ? "/login" : "/signup"}>
              {signup ? "Sign in" : "Create an account"}
            </Link>
          </p>
          <Link className="text-link" to="/discover">
            Explore public events <ArrowRight size={16} />
          </Link>
        </form>
      </section>
    </main>
  );
}

function Shell({ org, onSession }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  async function logout() {
    setBusy(true);
    setError("");
    try {
      await api("/auth/logout", { method: "POST" });
      onSession(null);
      navigate("/login");
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <nav aria-label="Workspace">
          <NavLink to="/" end>
            <LayoutDashboard size={18} /> Overview
          </NavLink>
          <NavLink
            to="/events"
            className={() =>
              location.pathname === "/events" ||
              (location.pathname.startsWith("/events/") && location.pathname !== "/events/new")
                ? "active"
                : ""
            }
          >
            <CalendarDays size={18} /> Events
          </NavLink>
          <NavLink to="/events/new">
            <Plus size={18} /> Create event
          </NavLink>
          <NavLink to="/discover">
            <Ticket size={18} /> Explore public events
          </NavLink>
        </nav>
        <div className="sidebar-footer">
          <div className="account">
            {org.logo ? (
              <img className="avatar" src={org.logo} alt="" />
            ) : (
              <span className="avatar">{org.name.slice(0, 1).toUpperCase()}</span>
            )}
            <div>
              <strong>{org.name}</strong>
              <small>Organizer</small>
            </div>
          </div>
          <button className="button logout" disabled={busy} onClick={logout}>
            <LogOut size={17} /> Sign out
          </button>
        </div>
      </aside>
      <div className="app-main">
        <header className="topbar">
          <span>
            Workspace <span className="muted">/</span>{" "}
            {location.pathname === "/" ? "Overview" : "Events"}
          </span>
          <span className="top-account">{org.name}</span>
        </header>
        <main className="workspace">
          <ErrorBox>{error}</ErrorBox>
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function App() {
  const [session, setSession] = useState(undefined);
  const [error, setError] = useState("");
  const load = () =>
    api("/auth/me")
      .then(setSession)
      .catch((error) => {
        if (error.status === 401) setSession(null);
        else setError(error.message);
      });
  useEffect(() => {
    void load();
  }, []);
  const auth = (element) =>
    session === undefined ? (
      error ? (
        <main className="public-error">
          <ErrorBox>{error}</ErrorBox>
          <button
            className="button"
            onClick={() => {
              setError("");
              void load();
            }}
          >
            Try again
          </button>
        </main>
      ) : (
        <Loading />
      )
    ) : (
      element
    );
  return (
    <Routes>
      <Route path="/discover" element={<Discover />} />
      <Route path="/event/:slug" element={<PublicEvent />} />
      <Route
        path="/login"
        element={auth(
          session ? <Navigate to="/" replace /> : <Auth key="login" onSession={setSession} />,
        )}
      />
      <Route
        path="/signup"
        element={auth(
          session ? <Navigate to="/" replace /> : <Auth key="signup" signup onSession={setSession} />,
        )}
      />
      <Route
        element={auth(
          session ? <Shell org={session} onSession={setSession} /> : <Navigate to="/discover" replace />,
        )}
      >
        <Route index element={<Dashboard org={session} />} />
        <Route path="events" element={<Dashboard org={session} all />} />
        <Route path="events/new" element={<CreateEvent org={session} />} />
        <Route path="events/:id" element={<EventDetail />} />
        <Route path="events/:id/edit" element={<EditEvent />} />
      </Route>
      <Route
        path="*"
        element={
          <main className="public-error">
            <h1>Page not found</h1>
            <Link className="button" to="/">
              Back to Eventora
            </Link>
          </main>
        }
      />
    </Routes>
  );
}
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);

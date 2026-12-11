import { useEffect, useState } from "react";

export async function api(path, options = {}) {
  const { body, ...config } = options;
  const form = body instanceof FormData;
  const response = await fetch("/api" + path, {
    ...config,
    headers: body && !form ? { "Content-Type": "application/json" } : undefined,
    body: body ? (form ? body : JSON.stringify(body)) : undefined,
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw Object.assign(new Error(error.error || "Request failed. Check your connection and retry."), {
      status: response.status,
    });
  }
  return response.status === 204 ? null : response.json();
}
export function useData(path) {
  const [state, setState] = useState({ data: null, error: "", loading: true });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    setState({ data: null, error: "", loading: true });
    api(path, { signal: controller.signal })
      .then((data) => setState({ data, error: "", loading: false }))
      .catch((error) => {
        if (!controller.signal.aborted) setState({ data: null, error: error.message, loading: false });
      });
    return () => controller.abort();
  }, [path, revision]);
  return { ...state, refresh: () => setRevision((value) => value + 1) };
}
export const dateLabel = (value) =>
  value ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value)) : "";
export const timeLabel = (value) =>
  value ? new Intl.DateTimeFormat(undefined, { timeStyle: "short" }).format(new Date(value)) : "";
export const dateTimeLocal = (value) => {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
export const sectionTypes = [
  "About the Event",
  "Event Schedule",
  "Speakers / Guests",
  "Sponsors",
  "Venue Details",
  "FAQs",
  "Contact Information",
];
export const fieldTypes = {
  text: "Short text",
  textarea: "Long text",
  email: "Email",
  phone: "Phone",
  number: "Number",
  select: "Dropdown",
  radio: "Radio",
  checkbox: "Checkbox",
  date: "Date",
};
export const withOptions = ["select", "radio", "checkbox"];
export const id = () => crypto.randomUUID();
export function defaults(org) {
  const future = (days) => new Date(Date.now() + days * 86400000).toISOString();
  return {
    name: "",
    description: "",
    category: "Conference",
    start: future(14),
    end: future(15),
    venue: "",
    mode: "Offline",
    organizer: org.name,
    contact: org.email,
    banner: "",
    logo: "",
    gallery: [],
    video: "",
    heading: "",
    highlights: "",
    template: "Editorial",
    color: "#5446e8",
    font: "Sans",
    sections: [{ id: id(), type: "About the Event", title: "About the Event", body: "", image: "" }],
    fields: [
      { id: id(), type: "text", label: "Full name", required: true, options: [] },
      { id: id(), type: "email", label: "Email", required: true, options: [] },
    ],
    tickets: [{ id: id(), name: "General admission", capacity: 100 }],
    capacity: 100,
    opens: future(0),
    closes: future(14),
  };
}

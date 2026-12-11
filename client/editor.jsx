import React, { useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Eye, Plus, Save, Trash2 } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  api,
  dateTimeLocal,
  defaults,
  fieldTypes,
  id,
  sectionTypes,
  useData,
  withOptions,
} from "./data";
import { ErrorBox, Field, Loading, Media } from "./ui";
import { Landing } from "./landing";

const steps = ["Event details", "Landing page", "Registration form", "Tickets & capacity"];
function textInput(label, key, event, update, options = {}) {
  const { type = "text", required = true, wide = false } = options;
  const change = (input) =>
    update(
      key,
      type === "number"
        ? input.value === ""
          ? ""
          : Number(input.value)
        : type === "datetime-local"
          ? input.value
            ? new Date(input.value).toISOString()
            : ""
          : input.value,
    );
  return (
    <Field label={label} wide={wide}>
      {type === "textarea" ? (
        <textarea
          required={required}
          maxLength={6000}
          value={event[key]}
          onChange={(e) => change(e.target)}
        />
      ) : (
        <input
          required={required}
          type={type}
          value={type === "datetime-local" ? dateTimeLocal(event[key]) : event[key]}
          min={type === "number" ? 1 : undefined}
          max={type === "number" ? 1000000 : undefined}
          onChange={(e) => change(e.target)}
        />
      )}
    </Field>
  );
}

function Editor({ initial }) {
  const [event, setEvent] = useState(() => ({
    ...initial,
    fields: initial.fields.map((field) => ({ ...field, optionInput: field.options.join("\n") })),
  }));
  const [step, setStep] = useState(0);
  const [visited, setVisited] = useState(0);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploads, setUploads] = useState(0);
  const [sectionType, setSectionType] = useState(sectionTypes[0]);
  const navigate = useNavigate();
  const update = (key, value) => setEvent((previous) => ({ ...previous, [key]: value }));
  const modify = (key, index, patch) =>
    setEvent((previous) => ({
      ...previous,
      [key]: previous[key].map((item, position) => (position === index ? { ...item, ...patch } : item)),
    }));
  const remove = (key, index) =>
    update(
      key,
      event[key].filter((_, position) => position !== index),
    );
  const add = (key, data) => update(key, [...event[key], { id: id(), ...data }]);
  const uploadChange = (delta) => setUploads((previous) => previous + delta);
  function move(index, by) {
    const sections = [...event.sections];
    [sections[index], sections[index + by]] = [sections[index + by], sections[index]];
    update("sections", sections);
  }
  async function next(formEvent) {
    formEvent.preventDefault();
    if (busy || uploads) return;
    setError("");
    if (!initial._id && step < 3) {
      setVisited(Math.max(visited, step + 1));
      setStep(step + 1);
      return;
    }
    setBusy(true);
    try {
      const fields = event.fields.map(({ optionInput, ...field }) => ({
        ...field,
        options: withOptions.includes(field.type)
          ? optionInput
              .split("\n")
              .map((value) => value.trim())
              .filter(Boolean)
          : [],
      }));
      const saved = await api(initial._id ? "/events/" + initial._id : "/events", {
        method: initial._id ? "PUT" : "POST",
        body: { ...event, fields, version: initial.__v },
      });
      navigate("/events/" + saved._id);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Link className="back-link" to={initial._id ? "/events/" + initial._id : "/events"}>
        <ArrowLeft size={15} /> Back to {initial._id ? "event" : "events"}
      </Link>
      <div className="page-heading">
        <div>
          <h1>{initial._id ? "Edit event" : "Create an event"}</h1>
          <p>Set up the details, public page, registration form and free tickets.</p>
        </div>
        <button className="button" disabled={uploads > 0} onClick={() => setPreview((value) => !value)}>
          <Eye size={17} />
          {preview ? "Return to editor" : "Preview page"}
        </button>
      </div>
      {preview ? (
        <div className="preview-frame">
          <Landing
            event={{
              ...event,
              fields: event.fields.map((field) => ({
                ...field,
                options: field.optionInput.split("\n").filter(Boolean),
              })),
            }}
            preview
          />
        </div>
      ) : (
        <>
          <nav className="step-nav" aria-label="Event creation steps">
            {steps.map((name, index) => (
              <button
                type="button"
                key={name}
                className={step === index ? "selected" : ""}
                aria-current={step === index ? "step" : undefined}
                disabled={uploads > 0 || (!initial._id && index > visited)}
                onClick={() => {
                  setStep(index);
                  setError("");
                }}
              >
                <span>{index + 1}</span>
                {name}
              </button>
            ))}
          </nav>
          <form onSubmit={next} className="panel editor">
            <header className="panel-heading">
              <h2>{steps[step]}</h2>
            </header>
            {step === 0 && (
              <div className="form-grid">
                {textInput("Event name *", "name", event, update)}
                {textInput("Category *", "category", event, update)}
                {textInput("Description *", "description", event, update, {
                  type: "textarea",
                  wide: true,
                })}
                {textInput("Starts at *", "start", event, update, { type: "datetime-local" })}
                {textInput("Ends at *", "end", event, update, { type: "datetime-local" })}
                <Field label="Event mode">
                  <select value={event.mode} onChange={(e) => update("mode", e.target.value)}>
                    <option>Offline</option>
                    <option>Online</option>
                  </select>
                </Field>
                {textInput(
                  event.mode === "Online" ? "Online location *" : "Venue *",
                  "venue",
                  event,
                  update,
                )}
                {textInput("Organizer name *", "organizer", event, update)}
                {textInput("Contact information *", "contact", event, update)}
                {["banner", "logo"].map((key) => (
                  <Media
                    key={key}
                    label={"Event " + key}
                    value={event[key]}
                    onChange={(value) => update(key, value)}
                    onBusy={uploadChange}
                  />
                ))}
                {textInput("Promotional video URL", "video", event, update, {
                  type: "url",
                  required: false,
                  wide: true,
                })}
                {event.gallery.map((value, index) => (
                  <div key={index}>
                    <Media
                      label={"Gallery image " + (index + 1)}
                      value={value}
                      onBusy={uploadChange}
                      onChange={(url) =>
                        setEvent((previous) => ({
                          ...previous,
                          gallery: previous.gallery.map((image, position) =>
                            position === index ? url : image,
                          ),
                        }))
                      }
                    />
                    <button
                      type="button"
                      className="text-button danger"
                      onClick={() => remove("gallery", index)}
                      disabled={uploads > 0}
                    >
                      Remove gallery slot
                    </button>
                  </div>
                ))}
                {event.gallery.length < 8 && (
                  <button
                    className="button"
                    type="button"
                    onClick={() => update("gallery", [...event.gallery, ""])}
                  >
                    <Plus size={16} /> Add gallery image
                  </button>
                )}
              </div>
            )}
            {step === 1 && (
              <div className="stack">
                <div className="form-grid">
                  {textInput("Page heading", "heading", event, update, { required: false, wide: true })}
                  {textInput("Highlights", "highlights", event, update, {
                    required: false,
                    type: "textarea",
                    wide: true,
                  })}
                  <Field label="Template">
                    <select value={event.template} onChange={(e) => update("template", e.target.value)}>
                      <option>Editorial</option>
                      <option>Spotlight</option>
                      <option>Photo Trail</option>
                    </select>
                  </Field>
                  <Field label="Font">
                    <select value={event.font} onChange={(e) => update("font", e.target.value)}>
                      <option>Sans</option>
                      <option>Serif</option>
                      <option>Mono</option>
                    </select>
                  </Field>
                  <Field label="Accent color">
                    <input
                      type="color"
                      value={event.color}
                      onChange={(e) => update("color", e.target.value)}
                    />
                  </Field>
                </div>
                <h3>Page sections</h3>
                {event.sections.map((item, index) => (
                  <div className="builder-item stack" key={item.id}>
                    <div className="builder-header">
                      <strong>{item.type}</strong>
                      <div className="row">
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={"Move " + item.title + " up"}
                          disabled={!index}
                          onClick={() => move(index, -1)}
                        >
                          <ArrowUp size={16} />
                        </button>
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={"Move " + item.title + " down"}
                          disabled={index === event.sections.length - 1}
                          onClick={() => move(index, 1)}
                        >
                          <ArrowDown size={16} />
                        </button>
                        <button
                          type="button"
                          className="icon-button danger"
                          aria-label={"Remove " + item.title}
                          disabled={uploads > 0}
                          onClick={() => remove("sections", index)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                    <Field label="Section heading">
                      <input
                        required
                        maxLength={120}
                        value={item.title}
                        onChange={(e) => modify("sections", index, { title: e.target.value })}
                      />
                    </Field>
                    <Field label="Section content">
                      <textarea
                        maxLength={6000}
                        value={item.body}
                        onChange={(e) => modify("sections", index, { body: e.target.value })}
                      />
                    </Field>
                    <Media
                      label="Section image"
                      value={item.image}
                      onChange={(image) =>
                        setEvent((previous) => ({
                          ...previous,
                          sections: previous.sections.map((section) =>
                            section.id === item.id ? { ...section, image } : section,
                          ),
                        }))
                      }
                      onBusy={uploadChange}
                    />
                  </div>
                ))}
                <div className="row wrap">
                  <select
                    aria-label="Section type"
                    value={sectionType}
                    onChange={(e) => setSectionType(e.target.value)}
                  >
                    {sectionTypes.map((type) => (
                      <option key={type}>{type}</option>
                    ))}
                  </select>
                  <button
                    className="button"
                    type="button"
                    disabled={event.sections.length >= 24}
                    onClick={() =>
                      add("sections", { type: sectionType, title: sectionType, body: "", image: "" })
                    }
                  >
                    <Plus size={16} /> Add section
                  </button>
                </div>
              </div>
            )}
            {step === 2 && (
              <div className="stack">
                <p className="muted">
                  Keep one required email field so participants can receive confirmations.
                </p>
                {event.fields.map((item, index) => (
                  <div className="builder-item stack" key={item.id}>
                    <div className="builder-header">
                      <strong>{item.label || "New field"}</strong>
                      <button
                        type="button"
                        className="icon-button danger"
                        aria-label={"Remove " + item.label}
                        onClick={() => remove("fields", index)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                    <div className="form-grid">
                      <Field label="Field label">
                        <input
                          required
                          maxLength={100}
                          value={item.label}
                          onChange={(e) => modify("fields", index, { label: e.target.value })}
                        />
                      </Field>
                      <Field label="Field type">
                        <select
                          value={item.type}
                          onChange={(e) => modify("fields", index, { type: e.target.value })}
                        >
                          {Object.entries(fieldTypes).map(([key, label]) => (
                            <option key={key} value={key}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </Field>
                    </div>
                    {withOptions.includes(item.type) && (
                      <Field label="Options (one per line)">
                        <textarea
                          required
                          value={item.optionInput}
                          onChange={(e) => modify("fields", index, { optionInput: e.target.value })}
                        />
                      </Field>
                    )}
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={item.required}
                        onChange={(e) => modify("fields", index, { required: e.target.checked })}
                      />{" "}
                      Required field
                    </label>
                  </div>
                ))}
                <button
                  type="button"
                  className="button"
                  disabled={event.fields.length >= 40}
                  onClick={() =>
                    add("fields", {
                      label: "",
                      type: "text",
                      required: false,
                      options: [],
                      optionInput: "",
                    })
                  }
                >
                  <Plus size={16} /> Add field
                </button>
              </div>
            )}
            {step === 3 && (
              <div className="stack">
                <div className="form-grid">
                  {textInput("Maximum registrations *", "capacity", event, update, {
                    type: "number",
                    wide: true,
                  })}
                  {textInput("Registration opens *", "opens", event, update, { type: "datetime-local" })}
                  {textInput("Registration closes *", "closes", event, update, {
                    type: "datetime-local",
                  })}
                </div>
                <h3>Free ticket categories</h3>
                {event.tickets.map((ticket, index) => (
                  <div className="builder-item ticket-form" key={ticket.id}>
                    <Field label="Category name">
                      <input
                        required
                        maxLength={80}
                        value={ticket.name}
                        onChange={(e) => modify("tickets", index, { name: e.target.value })}
                      />
                    </Field>
                    <Field label="Quantity">
                      <input
                        required
                        type="number"
                        min="1"
                        max="1000000"
                        value={ticket.capacity}
                        onChange={(e) =>
                          modify("tickets", index, {
                            capacity: e.target.value === "" ? "" : Number(e.target.value),
                          })
                        }
                      />
                    </Field>
                    <button
                      type="button"
                      className="icon-button danger"
                      disabled={event.tickets.length === 1}
                      aria-label={"Remove " + ticket.name}
                      onClick={() => remove("tickets", index)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="button"
                  disabled={event.tickets.length >= 20}
                  onClick={() => add("tickets", { name: "", capacity: 25 })}
                >
                  <Plus size={16} /> Add ticket category
                </button>
              </div>
            )}
            <ErrorBox>{error}</ErrorBox>
            <footer className="editor-footer">
              {step > 0 && (
                <button className="button" type="button" onClick={() => setStep(step - 1)}>
                  <ArrowLeft size={16} /> Previous
                </button>
              )}
              <button className="button primary" disabled={busy || uploads > 0}>
                {busy
                  ? "Saving..."
                  : initial._id
                    ? "Save changes"
                    : step === 3
                      ? "Save draft"
                      : "Continue"}
                {initial._id || step === 3 ? <Save size={16} /> : <ArrowRight size={16} />}
              </button>
            </footer>
          </form>
        </>
      )}
    </>
  );
}
export function CreateEvent({ org }) {
  const [initial] = useState(() => defaults(org));
  return <Editor initial={initial} />;
}
export function EditEvent() {
  const { id } = useParams();
  const { data, error, loading } = useData("/events/" + id);
  if (loading) return <Loading />;
  if (error) return <ErrorBox>{error}</ErrorBox>;
  return <Editor initial={data} key={data._id} />;
}

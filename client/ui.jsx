import React, { useState } from "react";
import { ImagePlus, LoaderCircle, X } from "lucide-react";
import { api } from "./data";

export function ErrorBox({ children }) {
  return children ? (
    <div className="error" role="alert">
      {children}
    </div>
  ) : null;
}
export function Loading() {
  return (
    <div className="loading" role="status">
      <LoaderCircle size={22} /> Loading...
    </div>
  );
}
export function Empty({ icon: Icon, title, children }) {
  return (
    <div className="empty">
      {Icon && (
        <span className="empty-icon">
          <Icon size={24} />
        </span>
      )}
      <h3>{title}</h3>
      {children}
    </div>
  );
}
export function Field({ label, children, wide = false }) {
  return (
    <label className={"field" + (wide ? " wide" : "")}>
      <span>{label}</span>
      {children}
    </label>
  );
}
export function Media({ label, value, onChange, onBusy }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function upload(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return setError("Choose an image up to 5 MB.");
    const form = new FormData();
    form.append("image", file);
    setBusy(true);
    onBusy?.(1);
    setError("");
    try {
      onChange((await api("/media", { method: "POST", body: form })).url);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
      onBusy?.(-1);
    }
  }
  return (
    <div className="field">
      <span>{label}</span>
      <div className="media-box">
        {value && <img src={value} alt="Uploaded preview" />}
        <label className="upload-button">
          <ImagePlus size={16} />
          {busy ? "Uploading..." : value ? "Replace image" : "Upload image"}
          <input
            disabled={busy}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={upload}
          />
        </label>
        {value && (
          <button
            type="button"
            className="icon-button"
            aria-label={"Remove " + label}
            onClick={() => onChange("")}
          >
            <X size={17} />
          </button>
        )}
      </div>
      <ErrorBox>{error}</ErrorBox>
    </div>
  );
}

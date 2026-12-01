import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase.js";
import {
  checkImage,
  getAnnouncementImageUrl,
  removeAnnouncementImage,
  uploadAnnouncementImage,
} from "../../../lib/announcementImages.js";

const dateFormat = new Intl.DateTimeFormat("en-NG", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

// event_date is a plain date, so add a time to stop timezones shifting it by a day
function postDate(item) {
  if (item.event_date) {
    return {
      iso: item.event_date,
      label: dateFormat.format(new Date(`${item.event_date}T00:00:00`)),
    };
  }
  return { iso: item.created_at, label: `Posted ${dateFormat.format(new Date(item.created_at))}` };
}

// Optional image picker with a preview (reuses the photo button styles)
function ImageField({ file, onPick, onRemove }) {
  const [previewUrl, setPreviewUrl] = useState(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function handleChange(event) {
    const picked = event.target.files?.[0];
    event.target.value = ""; // lets the same file be chosen again later
    if (picked) onPick(picked);
  }

  return (
    <div className="admin-announcement-body admin-image-field">
      <span className="admin-image-preview">
        {previewUrl ? <img alt="" src={previewUrl} /> : <span aria-hidden="true">No image</span>}
      </span>
      <div className="admin-photo-controls">
        <span className="admin-photo-label">
          Image <span>(optional)</span>
        </span>
        <div className="admin-photo-buttons">
          <label className="admin-photo-choose">
            {file ? "Change image" : "Choose image"}
            <input accept="image/jpeg,image/png,image/webp" onChange={handleChange} type="file" />
          </label>
          {file && (
            <button className="admin-photo-remove" onClick={onRemove} type="button">
              Remove
            </button>
          )}
        </div>
        <small>JPG, PNG or WebP. It is resized automatically and shown on the landing page.</small>
      </div>
    </div>
  );
}

export default function AnnouncementsPage() {
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [announcementError, setAnnouncementError] = useState("");

  const [title, setTitle] = useState("");
  const [type, setType] = useState("announcement");
  const [eventDate, setEventDate] = useState("");
  const [body, setBody] = useState("");
  const [imageFile, setImageFile] = useState(null);
  const [imageAlt, setImageAlt] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");

  const loadAnnouncements = useCallback(async () => {
    setLoading(true);
    setAnnouncementError("");
    const { data, error } = await supabase
      .from("announcements")
      .select("id, title, type, event_date, body, image_path, image_alt, created_at")
      .order("created_at", { ascending: false });

    if (error) setAnnouncementError("Could not load events and announcements.");
    else setAnnouncements(data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAnnouncements();
  }, [loadAnnouncements]);

  function pickImage(file) {
    const problem = checkImage(file);
    if (problem) {
      setFormError(problem);
      return;
    }
    setFormError("");
    setImageFile(file);
  }

  async function publishAnnouncement(event) {
    event.preventDefault();
    setFormError("");
    setNotice("");

    const trimmedTitle = title.trim();
    const trimmedBody = body.trim();
    if (!trimmedTitle || !trimmedBody) {
      setFormError("Enter a title and details before publishing.");
      return;
    }

    setPublishing(true);

    // Upload the image first. If that fails we stop, rather than publish without it.
    let imagePath = null;
    if (imageFile) {
      try {
        imagePath = await uploadAnnouncementImage(imageFile);
      } catch {
        setPublishing(false);
        setFormError("Could not upload the image. Please try again.");
        return;
      }
    }

    const { error } = await supabase.from("announcements").insert({
      title: trimmedTitle,
      type,
      event_date: type === "event" && eventDate ? eventDate : null,
      body: trimmedBody,
      image_path: imagePath,
      image_alt: imagePath ? imageAlt.trim() || null : null,
    });
    setPublishing(false);

    if (error) {
      if (imagePath) await removeAnnouncementImage(imagePath); // don't leave an unused file behind
      setFormError(
        error.code === "42501"
          ? "Your account is not allowed to publish. Sign in as an administrator."
          : "Unable to publish. Please try again."
      );
      return;
    }

    setTitle("");
    setType("announcement");
    setEventDate("");
    setBody("");
    setImageFile(null);
    setImageAlt("");
    setNotice("Published. It is now live in the Events & announcements section of the landing page.");
    loadAnnouncements();
  }

  async function deleteAnnouncement(item) {
    if (!window.confirm(`Delete "${item.title}"? It will also disappear from the landing page.`)) return;

    setAnnouncementError("");
    setNotice("");
    const { data, error } = await supabase
      .from("announcements")
      .delete()
      .eq("id", item.id)
      .select("id");

    if (error || !data?.length) {
      setAnnouncementError("Unable to remove this post. Please try again.");
      return;
    }
    removeAnnouncementImage(item.image_path);
    setAnnouncements((items) => items.filter((entry) => entry.id !== item.id));
  }

  return (
    <section aria-labelledby="admin-announcements-title" className="admin-panel admin-announcements-panel" id="announcements">
      <div className="admin-panel-heading">
        <div>
          <span className="admin-eyebrow">PUBLIC WEBSITE</span>
          <h2 id="admin-announcements-title">Events &amp; announcements</h2>
        </div>
        <span className="admin-subtle-badge">{loading ? "Loading…" : `${announcements.length} published`}</span>
      </div>

      <p className="admin-announcements-intro">
        Everything you publish here appears on the landing page straight away, including any image. Posts are
        public, so only add pictures you are happy for everyone to see.{" "}
        <a className="admin-text-link" href="/" rel="noreferrer" target="_blank">
          View landing page ↗
        </a>
      </p>

      <form className="admin-announcement-form" onSubmit={publishAnnouncement}>
        <label>
          Post title
          <input
            maxLength={120}
            onChange={(event) => setTitle(event.target.value)}
            required
            value={title}
          />
        </label>
        <label>
          Type
          <select onChange={(event) => setType(event.target.value)} value={type}>
            <option value="announcement">Announcement</option>
            <option value="event">Event</option>
          </select>
        </label>
        {type === "event" ? (
          <label>
            Event date <span>(optional)</span>
            <input onChange={(event) => setEventDate(event.target.value)} type="date" value={eventDate} />
          </label>
        ) : (
          <span aria-hidden="true" />
        )}
        <label className="admin-announcement-body">
          Details
          <textarea
            maxLength={1200}
            onChange={(event) => setBody(event.target.value)}
            required
            rows={4}
            value={body}
          />
        </label>

        <ImageField
          file={imageFile}
          onPick={pickImage}
          onRemove={() => {
            setImageFile(null);
            setImageAlt("");
          }}
        />
        {imageFile && (
          <label className="admin-announcement-body">
            Image description <span>(helps people using screen readers)</span>
            <input
              maxLength={200}
              onChange={(event) => setImageAlt(event.target.value)}
              placeholder="e.g. Pupils receiving prizes on Inter-house Sports Day"
              value={imageAlt}
            />
          </label>
        )}

        {formError && (
          <p className="admin-announcement-error" role="alert">
            {formError}
          </p>
        )}
        {notice && (
          <p className="admin-announcement-notice" role="status">
            {notice}
          </p>
        )}

        <button className="admin-publish-button" disabled={publishing} type="submit">
          {publishing ? "Publishing…" : "Publish to landing page"}
        </button>
      </form>

      {announcementError && (
        <p className="admin-announcement-error" role="alert">
          {announcementError}{" "}
          <button className="admin-text-link" onClick={loadAnnouncements} type="button">
            Try again
          </button>
        </p>
      )}
      {loading && <p className="admin-announcement-empty">Loading announcements…</p>}
      {!loading && !announcementError && announcements.length === 0 && (
        <p className="admin-announcement-empty">No posts yet. Your published updates will appear here.</p>
      )}

      <div aria-label="Published events and announcements" className="admin-announcement-list">
        {!loading &&
          !announcementError &&
          announcements.map((item) => {
            const date = postDate(item);
            const imageUrl = getAnnouncementImageUrl(item.image_path);
            return (
              <article className="admin-announcement-item" key={item.id}>
                <div>
                  {imageUrl && (
                    <img
                      alt={item.image_alt || ""}
                      className="admin-announcement-thumb"
                      loading="lazy"
                      src={imageUrl}
                    />
                  )}
                  <span className="admin-announcement-type">{item.type === "event" ? "Event" : "Announcement"}</span>
                  <time dateTime={date.iso}>{date.label}</time>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </div>
                <button
                  aria-label={`Delete ${item.title}`}
                  className="admin-announcement-delete"
                  onClick={() => deleteAnnouncement(item)}
                  type="button"
                >
                  Delete
                </button>
              </article>
            );
          })}
      </div>
    </section>
  );
}
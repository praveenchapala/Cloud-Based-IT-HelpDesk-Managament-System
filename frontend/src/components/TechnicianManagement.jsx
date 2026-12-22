import { useCallback, useEffect, useState } from "react";
import {
  getTechnicians,
  updateTechnicianProfile,
  updateAdminTechnicianAvailability,
  getMyTechnicianProfile,
  updateMyAvailability,
} from "../services/api";
import "./TechnicianManagement.css";

const AVAILABILITY_OPTIONS = ["AVAILABLE", "BUSY", "UNAVAILABLE"];

function unwrapData(response) {
  return response?.data ?? [];
}

function TechnicianManagement({ role, user }) {
  const isAdmin = role === "ADMIN";
  const [technicians, setTechnicians] = useState([]);
  const [myProfile, setMyProfile] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [availabilitySaving, setAvailabilitySaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadData = useCallback(async () => {
    try {
      if (isAdmin) {
        const response = await getTechnicians();
        const rows = unwrapData(response);
        const safeRows = Array.isArray(rows) ? rows : [];
        setTechnicians(safeRows);
        setDrafts(Object.fromEntries(safeRows.map((technician) => [
          technician.id,
          {
            skillsText: (technician.skills || []).join(", "),
            supportDepartment: technician.supportDepartment || "",
            maxActiveTickets: technician.maxActiveTickets || "",
          },
        ])));
      } else {
        const response = await getMyTechnicianProfile();
        setMyProfile(response?.data || null);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load technician information.");
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadData();
    });
    return () => { cancelled = true; };
  }, [loadData]);

  function updateDraft(userId, field, value) {
    setDrafts((previous) => ({
      ...previous,
      [userId]: { ...previous[userId], [field]: value },
    }));
  }

  async function saveProfile(technician) {
    const draft = drafts[technician.id];
    if (!draft) return;

    const skills = draft.skillsText
      .split(",")
      .map((skill) => skill.trim())
      .filter(Boolean);

    try {
      setSavingId(technician.id);
      setError("");
      setMessage("");
      await updateTechnicianProfile(technician.id, {
        skills,
        supportDepartment: draft.supportDepartment,
        maxActiveTickets: Number(draft.maxActiveTickets),
      });
      setMessage(`Profile saved for ${technician.name}.`);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to save technician profile.");
    } finally {
      setSavingId("");
    }
  }

  async function saveAdminAvailability(technician, availabilityStatus) {
    try {
      setSavingId(technician.id);
      setError("");
      setMessage("");
      await updateAdminTechnicianAvailability(technician.id, availabilityStatus);
      setTechnicians((previous) => previous.map((item) =>
        item.id === technician.id ? { ...item, availabilityStatus } : item
      ));
      setMessage(`${technician.name}'s availability updated.`);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to update availability.");
    } finally {
      setSavingId("");
    }
  }

  async function saveMyAvailability(availabilityStatus) {
    try {
      setAvailabilitySaving(true);
      setError("");
      setMessage("");
      const response = await updateMyAvailability(availabilityStatus);
      setMyProfile(response?.data || { ...myProfile, availabilityStatus });
      setMessage("Your availability has been updated.");
    } catch (err) {
      setError(err.response?.data?.message || "Unable to update your availability.");
    } finally {
      setAvailabilitySaving(false);
    }
  }

  if (loading) {
    return <section className="technician-page"><p>Loading technician information...</p></section>;
  }

  return (
    <section className="technician-page">
      <div className="technician-page-heading">
        <div>
          <p className="technician-eyebrow">SERVICE OPERATIONS</p>
          <h2>{isAdmin ? "Technician management" : "My technician profile"}</h2>
          <p>
            {isAdmin
              ? "Manage support skills, departments, availability and ticket capacity."
              : "View your support profile and update your own availability."}
          </p>
        </div>
        <button className="technician-refresh" type="button" onClick={loadData}>
          Refresh
        </button>
      </div>

      {error && <div className="technician-alert technician-alert-error" role="alert">{error}</div>}
      {message && <div className="technician-alert technician-alert-success" role="status">{message}</div>}

      {isAdmin ? (
        technicians.length === 0 ? (
          <div className="technician-empty">
            <h3>No support engineers found</h3>
            <p>Only existing accounts with the SUPPORT_ENGINEER role appear here.</p>
          </div>
        ) : (
          <div className="technician-grid">
            {technicians.map((technician) => {
              const draft = drafts[technician.id] || {};
              const capacity = Number(technician.maxActiveTickets) || 0;
              const workload = Number(technician.activeAssignedTickets) || 0;
              const workloadPercent = capacity > 0
                ? Math.min(100, Math.round((workload / capacity) * 100))
                : 0;

              return (
                <article className="technician-card" key={technician.id}>
                  <div className="technician-card-top">
                    <div className="technician-avatar">
                      {(technician.name || technician.email || "T").slice(0, 1).toUpperCase()}
                    </div>
                    <div className="technician-identity">
                      <h3>{technician.name}</h3>
                      <p>{technician.email}</p>
                    </div>
                    <span className={`technician-status status-${(technician.availabilityStatus || "UNAVAILABLE").toLowerCase()}`}>
                      {(technician.availabilityStatus || "UNAVAILABLE").replaceAll("_", " ")}
                    </span>
                  </div>

                  <div className="technician-workload">
                    <div className="technician-workload-label">
                      <span>Active workload</span>
                      <strong>{workload} / {capacity || "Not configured"}</strong>
                    </div>
                    <div className="technician-progress-track">
                      <span style={{ width: `${workloadPercent}%` }} />
                    </div>
                    {capacity === 0 && <small>Set capacity before considering this technician for automated assignment.</small>}
                    {capacity > 0 && workload > capacity && <small className="technician-over-capacity">Current assignments exceed configured capacity.</small>}
                  </div>

                  <div className="technician-fields">
                    <label>
                      Skills <span>Comma-separated</span>
                      <input
                        value={draft.skillsText || ""}
                        onChange={(event) => updateDraft(technician.id, "skillsText", event.target.value)}
                        placeholder="Java, Networking, Windows"
                        maxLength={1000}
                      />
                    </label>
                    <label>
                      Support department
                      <input
                        value={draft.supportDepartment || ""}
                        onChange={(event) => updateDraft(technician.id, "supportDepartment", event.target.value)}
                        placeholder="IT"
                        maxLength={80}
                      />
                    </label>
                    <label>
                      Maximum active tickets
                      <input
                        type="number"
                        min="1"
                        max="50"
                        step="1"
                        value={draft.maxActiveTickets ?? ""}
                        onChange={(event) => updateDraft(technician.id, "maxActiveTickets", event.target.value)}
                        placeholder="e.g. 8"
                      />
                    </label>
                    <label>
                      Availability
                      <select
                        value={technician.availabilityStatus || "UNAVAILABLE"}
                        onChange={(event) => saveAdminAvailability(technician, event.target.value)}
                        disabled={savingId === technician.id}
                      >
                        {AVAILABILITY_OPTIONS.map((status) => (
                          <option value={status} key={status}>{status.replaceAll("_", " ")}</option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="technician-card-footer">
                    <span>{Number(technician.is_active) === 1 ? "Active account" : "Inactive account"}</span>
                    <button
                      type="button"
                      onClick={() => saveProfile(technician)}
                      disabled={savingId === technician.id}
                    >
                      {savingId === technician.id ? "Saving..." : "Save profile"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : (
        <article className="technician-card technician-own-card">
          <div className="technician-card-top">
            <div className="technician-avatar">
              {(myProfile?.name || user?.name || "T").slice(0, 1).toUpperCase()}
            </div>
            <div className="technician-identity">
              <h3>{myProfile?.name || user?.name}</h3>
              <p>{myProfile?.email || user?.email}</p>
            </div>
          </div>
          <div className="technician-own-details">
            <div><span>Department</span><strong>{myProfile?.supportDepartment || "Not configured"}</strong></div>
            <div><span>Skills</span><strong>{myProfile?.skills?.length ? myProfile.skills.join(", ") : "Not configured"}</strong></div>
            <div><span>Ticket capacity</span><strong>{myProfile?.maxActiveTickets || "Not configured"}</strong></div>
          </div>
          <label className="technician-own-availability">
            My availability
            <select
              value={myProfile?.availabilityStatus || "UNAVAILABLE"}
              onChange={(event) => saveMyAvailability(event.target.value)}
              disabled={availabilitySaving}
            >
              {AVAILABILITY_OPTIONS.map((status) => (
                <option value={status} key={status}>{status.replaceAll("_", " ")}</option>
              ))}
            </select>
          </label>
          <p className="technician-help-text">
            You can change only your own availability. Skills, department and capacity are managed by an administrator.
          </p>
        </article>
      )}
    </section>
  );
}

export default TechnicianManagement;

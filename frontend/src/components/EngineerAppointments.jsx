import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  MapPin,
  RefreshCw,
  UserRound,
  Video,
  Play,
  Check,
  UserX,
} from "lucide-react";
import {
  getMyEngineerAppointments,
  updateEngineerAppointmentStatus,
} from "../services/api";
import "./EngineerAppointments.css";

function extractAppointments(payload) {
  // Accept the common response envelopes returned by the API.
  const candidates = [
    payload,
    payload?.appointments,
    payload?.data,
    payload?.data?.appointments,
    payload?.data?.data,
  ];

  return candidates.find(Array.isArray) || [];
}

function formatDate(value) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatTime(value) {
  if (!value) return "Time unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

function statusClass(status) {
  return String(status || "UNKNOWN").toLowerCase().replaceAll("_", "-");
}

function getErrorMessage(error) {
  return (
    error?.response?.data?.message ||
    error?.message ||
    "Unable to complete the request. Please try again."
  );
}

export default function EngineerAppointments() {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadAppointments = useCallback(async () => {
    try {

      const response = await getMyEngineerAppointments();
      setAppointments(extractAppointments(response));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadAppointments();
    });
    return () => { cancelled = true; };
  }, [loadAppointments]);

  function refreshAppointments() {
    setRefreshing(true);
    void loadAppointments();
  }

  const counts = useMemo(() => ({
    total: appointments.length,
    confirmed: appointments.filter((item) => item.status === "CONFIRMED").length,
    inProgress: appointments.filter((item) => item.status === "IN_PROGRESS").length,
    completed: appointments.filter((item) => item.status === "COMPLETED").length,
  }), [appointments]);

  async function handleStatusUpdate(appointment, nextStatus) {
    const appointmentId = appointment.appointmentId;
    if (!appointmentId || updatingId) return;

    const confirmationText = nextStatus === "NO_SHOW"
      ? "Mark this appointment as No Show?"
      : nextStatus === "COMPLETED"
        ? "Mark this appointment as Completed?"
        : "Start this appointment?";
    if (!window.confirm(confirmationText)) return;

    try {
      setUpdatingId(appointmentId);
      setError("");
      setSuccess("");
      await updateEngineerAppointmentStatus(appointmentId, nextStatus);
      setSuccess(`Appointment status changed to ${nextStatus.replaceAll("_", " ")}.`);
      await loadAppointments({ silent: true });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <section className="engineer-appointments">
      <div className="ea-intro">
        <div>
          <span className="ea-eyebrow">SUPPORT WORKSPACE</span>
          <h2>Appointment overview</h2>
          <p>Review your scheduled employee sessions and update their progress.</p>
        </div>
        <button
          type="button"
          className="ea-refresh"
          onClick={refreshAppointments}
          disabled={refreshing || loading}
        >
          <RefreshCw size={16} className={refreshing ? "ea-spin" : ""} />
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {error && (
        <div className="ea-alert ea-alert-error" role="alert">
          <AlertCircle size={17} />
          <span>{error}</span>
          <button type="button" onClick={() => setError("")} aria-label="Dismiss error">×</button>
        </div>
      )}
      {success && (
        <div className="ea-alert ea-alert-success" role="status">
          <CheckCircle2 size={17} />
          <span>{success}</span>
          <button type="button" onClick={() => setSuccess("")} aria-label="Dismiss success">×</button>
        </div>
      )}

      <div className="ea-stats">
        <article className="ea-stat">
          <span className="ea-stat-icon ea-blue"><CalendarDays size={19} /></span>
          <div><small>Total appointments</small><strong>{counts.total}</strong></div>
        </article>
        <article className="ea-stat">
          <span className="ea-stat-icon ea-amber"><Clock3 size={19} /></span>
          <div><small>Confirmed</small><strong>{counts.confirmed}</strong></div>
        </article>
        <article className="ea-stat">
          <span className="ea-stat-icon ea-violet"><Play size={19} /></span>
          <div><small>In progress</small><strong>{counts.inProgress}</strong></div>
        </article>
        <article className="ea-stat">
          <span className="ea-stat-icon ea-green"><CheckCircle2 size={19} /></span>
          <div><small>Completed</small><strong>{counts.completed}</strong></div>
        </article>
      </div>

      <div className="ea-list-heading">
        <div>
          <h3>Assigned appointments</h3>
          <p>Appointments assigned to your support engineer account.</p>
        </div>
        <span className="ea-total">{appointments.length} total</span>
      </div>

      {loading ? (
        <div className="ea-state">
          <span className="ea-loader" />
          <strong>Loading appointments...</strong>
        </div>
      ) : appointments.length === 0 ? (
        <div className="ea-state">
          <span className="ea-empty-icon"><CalendarDays size={25} /></span>
          <strong>No appointments assigned</strong>
          <p>When an employee books an appointment with you, it will appear here.</p>
          <button type="button" className="ea-refresh" onClick={() => loadAppointments({ silent: true })} disabled={refreshing}>
            <RefreshCw size={15} /> Check again
          </button>
        </div>
      ) : (
        <div className="ea-cards">
          {appointments.map((appointment) => {
            const id = appointment.appointmentId || appointment.id;
            const status = appointment.status || "UNKNOWN";
            const isUpdating = updatingId === appointment.appointmentId;
            const canStart = status === "CONFIRMED";
            const canComplete = status === "IN_PROGRESS";

            return (
              <article className="ea-card" key={id}>
                <div className="ea-card-top">
                  <div className="ea-card-title">
                    <span className="ea-category">{appointment.category || "Support"}</span>
                    <h4>{appointment.title || "Support appointment"}</h4>
                    <p>{appointment.description || "No additional description provided."}</p>
                  </div>
                  <span className={`ea-status ea-status-${statusClass(status)}`}>{status.replaceAll("_", " ")}</span>
                </div>

                <div className="ea-meta-grid">
                  <div className="ea-meta">
                    <UserRound size={16} />
                    <span><small>Employee</small><strong>{appointment.employeeName || appointment.employeeEmail || "Employee"}</strong></span>
                  </div>
                  <div className="ea-meta">
                    <CalendarDays size={16} />
                    <span><small>Date</small><strong>{formatDate(appointment.scheduledStart)}</strong></span>
                  </div>
                  <div className="ea-meta">
                    <Clock3 size={16} />
                    <span><small>Time (IST)</small><strong>{formatTime(appointment.scheduledStart)} – {formatTime(appointment.scheduledEnd)}</strong></span>
                  </div>
                  <div className="ea-meta">
                    {appointment.mode === "REMOTE" ? <Video size={16} /> : <MapPin size={16} />}
                    <span><small>Mode</small><strong>{appointment.mode || "Not specified"}</strong></span>
                  </div>
                </div>

                {(canStart || canComplete) && (
                  <div className="ea-actions">
                    {canStart && (
                      <>
                        <button type="button" className="ea-action-primary" disabled={Boolean(updatingId)} onClick={() => handleStatusUpdate(appointment, "IN_PROGRESS")}>
                          <Play size={15} /> {isUpdating ? "Updating..." : "Start session"}
                        </button>
                        <button type="button" className="ea-action-secondary" disabled={Boolean(updatingId)} onClick={() => handleStatusUpdate(appointment, "NO_SHOW")}>
                          <UserX size={15} /> Mark no-show
                        </button>
                      </>
                    )}
                    {canComplete && (
                      <button type="button" className="ea-action-primary" disabled={Boolean(updatingId)} onClick={() => handleStatusUpdate(appointment, "COMPLETED")}>
                        <Check size={15} /> {isUpdating ? "Updating..." : "Complete session"}
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

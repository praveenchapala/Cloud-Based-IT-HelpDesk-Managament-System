import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays, Clock3, UserRound, Video, MapPin, RefreshCw,
  Search, CheckCircle2, AlertCircle, XCircle, CalendarCheck,
} from "lucide-react";
import {
  getAvailableAppointmentSlots,
  bookAppointment,
  getMyAppointments,
  cancelMyAppointment,
} from "../services/api";
import "./EmployeeAppointments.css";

const CATEGORY_SUGGESTIONS = ["Linux", "Windows", "Networking", "Hardware", "Software", "Email", "Security", "Other"];

function getError(error) {
  return error?.response?.data?.message || error?.message || "Something went wrong. Please try again.";
}
function formatDate(value) {
  if (!value) return "Date unavailable";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return new Intl.DateTimeFormat("en-IN", { timeZone:"Asia/Kolkata", weekday:"short", day:"2-digit", month:"short", year:"numeric" }).format(d);
}
function formatTime(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", { timeZone:"Asia/Kolkata", hour:"2-digit", minute:"2-digit", hour12:true }).format(d);
}
function getLocalDateString(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone:"Asia/Kolkata", year:"numeric", month:"2-digit", day:"2-digit" }).formatToParts(date);
  const values = Object.fromEntries(parts.map(p => [p.type,p.value]));
  return `${values.year}-${values.month}-${values.day}`;
}
function unwrapAppointments(payload) {
  if (Array.isArray(payload?.appointments)) return payload.appointments;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.data?.appointments)) return payload.data.appointments;
  return [];
}

export default function EmployeeAppointments() {
  const [appointments, setAppointments] = useState([]);
  const [appointmentsLoading, setAppointmentsLoading] = useState(true);
  const [date, setDate] = useState(getLocalDateString());
  const [category, setCategory] = useState("Linux");
  const [mode, setMode] = useState("REMOTE");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [slots, setSlots] = useState([]);
  const [selectedSlot, setSelectedSlot] = useState("");
  const [selectedEngineer, setSelectedEngineer] = useState("");
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [booking, setBooking] = useState(false);
  const [cancellingId, setCancellingId] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadAppointments = useCallback(async () => {
    try {
      const response = await getMyAppointments();
      setAppointments(unwrapAppointments(response));
    } catch (err) {
      setError(getError(err));
    } finally {
      setAppointmentsLoading(false);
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
    setAppointmentsLoading(true);
    void loadAppointments();
  }

  const selectedSlotData = useMemo(
    () => slots.find(slot => slot.scheduledStart === selectedSlot),
    [slots, selectedSlot]
  );

  async function searchSlots(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setSlots([]);
    setSelectedSlot("");
    setSelectedEngineer("");
    if (!category.trim()) {
      setError("Enter a support category first.");
      return;
    }
    try {
      setSlotsLoading(true);
      const result = await getAvailableAppointmentSlots({ date, category: category.trim() });
      const available = Array.isArray(result?.slots) ? result.slots : [];
      setSlots(available);
      if (!available.length) setNotice("No available slots found for this category and date. Try another date or category.");
    } catch (err) {
      setError(getError(err));
    } finally {
      setSlotsLoading(false);
    }
  }

  async function submitBooking(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!selectedSlotData || !selectedEngineer) {
      setError("Select an available time slot and support engineer.");
      return;
    }
    if (!title.trim()) {
      setError("Enter an appointment title.");
      return;
    }
    try {
      setBooking(true);
      const result = await bookAppointment({
        engineerId: selectedEngineer,
        title: title.trim(),
        description: description.trim(),
        category: category.trim(),
        mode,
        scheduledStart: selectedSlotData.scheduledStart,
      });
      setNotice(result?.message || "Appointment booked successfully.");
      setTitle("");
      setDescription("");
      setSelectedSlot("");
      setSelectedEngineer("");
      setSlots([]);
      await loadAppointments();
    } catch (err) {
      setError(getError(err));
      // Slot may have been taken between search and booking. Refresh choices.
      if (err?.response?.status === 409) {
        try {
          const fresh = await getAvailableAppointmentSlots({ date, category: category.trim() });
          setSlots(Array.isArray(fresh?.slots) ? fresh.slots : []);
        } catch { /* Preserve the original booking error. */ }
      }
    } finally {
      setBooking(false);
    }
  }

  async function cancelAppointment(appointment) {
    if (appointment.status !== "CONFIRMED") return;
    if (!window.confirm("Cancel this appointment?")) return;
    try {
      setCancellingId(appointment.appointmentId);
      setError("");
      setNotice("");
      const result = await cancelMyAppointment(appointment.appointmentId);
      setNotice(result?.message || "Appointment cancelled.");
      await loadAppointments();
    } catch (err) {
      setError(getError(err));
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <main className="employee-appointments">
      <section className="eab-hero">
        <div>
          <span className="eab-eyebrow">MY IT SUPPORT</span>
          <h2>Book a support appointment</h2>
          <p>Choose a support category, find an available engineer and reserve a 30-minute session.</p>
        </div>
        <span className="eab-hero-icon"><CalendarCheck size={30} /></span>
      </section>

      {error && <div className="eab-message eab-error" role="alert"><AlertCircle size={17}/><span>{error}</span><button onClick={() => setError("")} aria-label="Dismiss">×</button></div>}
      {notice && <div className="eab-message eab-success" role="status"><CheckCircle2 size={17}/><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Dismiss">×</button></div>}

      <section className="eab-panel">
        <div className="eab-section-title">
          <div><h3>Find an available time</h3><p>Weekdays, 9:00 AM–5:00 PM IST. Lunch break: 1:00–2:00 PM.</p></div>
        </div>
        <form onSubmit={searchSlots} className="eab-search-form">
          <label className="eab-field">
            <span>Support category</span>
            <input list="eab-categories" value={category} onChange={e => setCategory(e.target.value)} placeholder="e.g. Linux" required />
            <datalist id="eab-categories">{CATEGORY_SUGGESTIONS.map(item => <option key={item} value={item}/>)}</datalist>
            <small>Must match an engineer's skill or support department.</small>
          </label>
          <label className="eab-field">
            <span>Appointment date</span>
            <input type="date" value={date} min={getLocalDateString()} onChange={e => setDate(e.target.value)} required />
          </label>
          <button className="eab-primary eab-search-button" type="submit" disabled={slotsLoading || !date || !category.trim()}>
            <Search size={16}/>{slotsLoading ? "Searching..." : "Find available slots"}
          </button>
        </form>

        {slots.length > 0 && (
          <form onSubmit={submitBooking} className="eab-booking-form">
            <div className="eab-slot-heading">
              <h4>Available time slots</h4>
              <span>{slots.length} times available</span>
            </div>
            <div className="eab-slot-grid">
              {slots.map(slot => (
                <button
                  type="button"
                  key={slot.scheduledStart}
                  className={`eab-slot ${selectedSlot === slot.scheduledStart ? "selected" : ""}`}
                  onClick={() => { setSelectedSlot(slot.scheduledStart); setSelectedEngineer(""); }}
                >
                  <Clock3 size={15}/>
                  <span>{slot.displayTime || formatTime(slot.scheduledStart)}</span>
                </button>
              ))}
            </div>

            {selectedSlotData && (
              <div className="eab-selected-slot">
                <div className="eab-selected-heading"><UserRound size={17}/><strong>Choose your support engineer</strong></div>
                <div className="eab-engineer-options">
                  {(selectedSlotData.engineers || []).map(engineer => (
                    <label className={`eab-engineer-option ${selectedEngineer === engineer.engineerId ? "selected" : ""}`} key={engineer.engineerId}>
                      <input type="radio" name="engineer" value={engineer.engineerId} checked={selectedEngineer === engineer.engineerId} onChange={e => setSelectedEngineer(e.target.value)} />
                      <span><strong>{engineer.engineerName}</strong><small>{(engineer.skills || []).join(", ") || engineer.supportDepartment || category}</small></span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="eab-form-divider"/>
            <div className="eab-booking-fields">
              <label className="eab-field">
                <span>Appointment title</span>
                <input value={title} onChange={e => setTitle(e.target.value)} maxLength={120} placeholder="e.g. Linux system configuration help" required />
              </label>
              <label className="eab-field">
                <span>Session mode</span>
                <select value={mode} onChange={e => setMode(e.target.value)}>
                  <option value="REMOTE">Remote</option>
                  <option value="IN_PERSON">In person</option>
                </select>
              </label>
              <label className="eab-field eab-full">
                <span>Description</span>
                <textarea value={description} onChange={e => setDescription(e.target.value)} rows={3} maxLength={1000} placeholder="Describe the issue you want help with (optional)." />
              </label>
            </div>
            <div className="eab-submit-row">
              <p>{selectedSlotData ? `${formatDate(selectedSlotData.scheduledStart)} · ${formatTime(selectedSlotData.scheduledStart)} IST · 30 minutes` : "Select a slot to continue."}</p>
              <button className="eab-primary" type="submit" disabled={booking || !selectedEngineer || !title.trim()}>
                {booking ? "Booking..." : "Confirm appointment"}
              </button>
            </div>
          </form>
        )}
        {slotsLoading && <div className="eab-inline-loading"><span/>Checking engineer availability...</div>}
      </section>

      <section className="eab-panel">
        <div className="eab-section-title eab-appointments-heading">
          <div><h3>My appointments</h3><p>View and manage your scheduled support sessions.</p></div>
          <button type="button" className="eab-refresh" onClick={refreshAppointments} disabled={appointmentsLoading}><RefreshCw size={15}/> Refresh</button>
        </div>
        {appointmentsLoading ? (
          <div className="eab-empty"><span className="eab-spinner"/><strong>Loading your appointments...</strong></div>
        ) : appointments.length === 0 ? (
          <div className="eab-empty"><CalendarDays size={27}/><strong>No appointments booked yet</strong><p>Your confirmed and past sessions will appear here.</p></div>
        ) : (
          <div className="eab-appointment-list">
            {appointments.map(item => (
              <article className="eab-appointment-card" key={item.appointmentId || item.id}>
                <div className="eab-appointment-top">
                  <div><span className="eab-category-tag">{item.category || "Support"}</span><h4>{item.title || "Support appointment"}</h4><p>{item.description || "No description provided."}</p></div>
                  <span className={`eab-status eab-status-${String(item.status || "").toLowerCase().replaceAll("_","-")}`}>{String(item.status || "UNKNOWN").replaceAll("_"," ")}</span>
                </div>
                <div className="eab-appointment-meta">
                  <span><UserRound size={15}/><b>{item.engineerName || item.engineerEmail || "Support engineer"}</b></span>
                  <span><CalendarDays size={15}/><b>{formatDate(item.scheduledStart)}</b></span>
                  <span><Clock3 size={15}/><b>{formatTime(item.scheduledStart)} – {formatTime(item.scheduledEnd)} IST</b></span>
                  <span>{item.mode === "REMOTE" ? <Video size={15}/> : <MapPin size={15}/>}<b>{item.mode || "—"}</b></span>
                </div>
                {item.status === "CONFIRMED" && (
                  <div className="eab-card-actions">
                    <button type="button" className="eab-cancel" onClick={() => cancelAppointment(item)} disabled={Boolean(cancellingId)}>
                      <XCircle size={15}/>{cancellingId === item.appointmentId ? "Cancelling..." : "Cancel appointment"}
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

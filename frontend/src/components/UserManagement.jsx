import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock3,
  RefreshCw,
  Search,
  ShieldCheck,
  UserRound,
  X
} from "lucide-react";
import {
  getAdminUsers,
  getAdminUserLifecycleHistory,
  updateAdminUserStatus
} from "../services/api";
import "./UserManagement.css";

const ROLES = ["ADMIN", "SUPPORT_ENGINEER", "EMPLOYEE"];

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
}

function UserManagement() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selectedUser, setSelectedUser] = useState(null);
  const [statusReason, setStatusReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");

  const loadUsers = useCallback(async () => {
    try {
      const response = await getAdminUsers();
      setUsers(Array.isArray(response?.data) ? response.data : []);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load user accounts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadUsers();
    });
    return () => { cancelled = true; };
  }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return users.filter(user => {
      const matchesQuery = !normalizedQuery ||
        [user.name, user.email, user.id].some(value =>
          String(value || "").toLowerCase().includes(normalizedQuery)
        );
      const matchesRole = roleFilter === "ALL" || user.role === roleFilter;
      const matchesStatus = statusFilter === "ALL" || user.status === statusFilter;
      return matchesQuery && matchesRole && matchesStatus;
    });
  }, [users, query, roleFilter, statusFilter]);

  const counts = useMemo(() => ({
    total: users.length,
    active: users.filter(user => user.status === "ACTIVE").length,
    inactive: users.filter(user => user.status === "INACTIVE").length
  }), [users]);

  async function openHistory(user) {
    setSelectedUser(user);
    setStatusReason("");
    setHistory([]);
    setHistoryError("");
    setHistoryLoading(true);
    try {
      const response = await getAdminUserLifecycleHistory(user.id);
      setHistory(Array.isArray(response?.data) ? response.data : []);
    } catch (err) {
      setHistoryError(err.response?.data?.message || "Unable to load account history.");
    } finally {
      setHistoryLoading(false);
    }
  }

  async function changeStatus() {
    if (!selectedUser || saving) return;
    const nextStatus = selectedUser.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    const reason = statusReason.trim();
    if (!reason) {
      setError("Enter a reason before changing the account status.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await updateAdminUserStatus(selectedUser.id, {
        status: nextStatus,
        reason
      });
      setNotice(response?.message || "Account status updated.");
      setSelectedUser(null);
      setStatusReason("");
      await loadUsers();
    } catch (err) {
      const details = err.response?.data?.data;
      const suffix = details
        ? ` (${details.unresolvedTickets} unresolved tickets, ${details.activeAppointments} upcoming appointments)`
        : "";
      setError((err.response?.data?.message || "Unable to update account status.") + suffix);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="user-management">
      <div className="user-management-intro">
        <div className="user-management-intro-copy">
          <span className="user-management-eyebrow">ADMINISTRATION</span>
          <p>Manage account access, review user details and track lifecycle activity.</p>
        </div>
        <div className="user-management-intro-actions">
          <span className="user-management-account-count">{counts.total} accounts</span>
          <button type="button" className="user-management-refresh" onClick={loadUsers} disabled={loading}>
            <RefreshCw size={16} className={loading ? "user-management-spin" : ""} />
            <span>{loading ? "Refreshing" : "Refresh"}</span>
          </button>
        </div>
      </div>

      <div className="user-management-stats">
        <article><span>Total accounts</span><strong>{counts.total}</strong><small>Registered users</small></article>
        <article className="user-management-stat-active"><span>Active</span><strong>{counts.active}</strong><small>Access enabled</small></article>
        <article className="user-management-stat-inactive"><span>Inactive</span><strong>{counts.inactive}</strong><small>Access disabled</small></article>
      </div>

      {error && <div className="user-management-alert error" role="alert"><AlertTriangle size={17}/><span>{error}</span><button onClick={() => setError("")} aria-label="Dismiss error"><X size={15}/></button></div>}
      {notice && <div className="user-management-alert success" role="status"><CheckCircle2 size={17}/><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Dismiss message"><X size={15}/></button></div>}

      <div className="user-management-toolbar">
        <label className="user-management-search">
          <Search size={17}/>
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search name, email or user ID" aria-label="Search users"/>
        </label>
        <select value={roleFilter} onChange={event => setRoleFilter(event.target.value)} aria-label="Filter by role">
          <option value="ALL">All roles</option>
          {ROLES.map(role => <option key={role} value={role}>{role.replaceAll("_", " ")}</option>)}
        </select>
        <select value={statusFilter} onChange={event => setStatusFilter(event.target.value)} aria-label="Filter by status">
          <option value="ALL">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </select>
      </div>

      <div className="user-management-table-wrap">
        {loading ? (
          <div className="user-management-empty"><RefreshCw size={20} className="user-management-spin"/><p>Loading user accounts…</p></div>
        ) : filteredUsers.length === 0 ? (
          <div className="user-management-empty"><UserRound size={25}/><strong>No matching users</strong><p>Change your search or filters and try again.</p></div>
        ) : (
          <table className="user-management-table">
            <thead><tr><th>User</th><th>Role</th><th>Status</th><th>Created</th><th>Action</th></tr></thead>
            <tbody>
              {filteredUsers.map(user => (
                <tr key={user.id}>
                  <td data-label="User">
                    <div className="user-management-identity">
                      <span className="user-management-avatar">{(user.name || user.email || "U").slice(0,1).toUpperCase()}</span>
                      <span><strong>{user.name || "Unnamed user"}</strong><small>{user.email}</small></span>
                    </div>
                  </td>
                  <td data-label="Role"><span className="user-management-role">{(user.role || "").replaceAll("_", " ")}</span></td>
                  <td data-label="Status"><span className={`user-management-status ${user.status === "ACTIVE" ? "active" : "inactive"}`}>{user.status}</span></td>
                  <td data-label="Created">{formatDate(user.created_at)}</td>
                  <td data-label="Action"><button type="button" className="user-management-view" onClick={() => openHistory(user)}>View details</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!loading && <footer className="user-management-table-footer">Showing {filteredUsers.length} of {users.length} accounts</footer>}
      </div>

      {selectedUser && (
        <div className="user-management-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !saving) setSelectedUser(null); }}>
          <section className="user-management-modal" role="dialog" aria-modal="true" aria-labelledby="user-management-modal-title">
            <header>
              <div><span className="user-management-eyebrow">ACCOUNT DETAILS</span><h3 id="user-management-modal-title">{selectedUser.name || "User account"}</h3><p>{selectedUser.email}</p></div>
              <button type="button" onClick={() => setSelectedUser(null)} disabled={saving} aria-label="Close details"><X size={19}/></button>
            </header>
            <div className="user-management-detail-grid">
              <div><span>Role</span><strong>{(selectedUser.role || "").replaceAll("_", " ")}</strong></div>
              <div><span>Current status</span><strong className={selectedUser.status === "ACTIVE" ? "text-active" : "text-inactive"}>{selectedUser.status}</strong></div>
              <div><span>Member since</span><strong>{formatDate(selectedUser.created_at)}</strong></div>
              <div><span>Last status change</span><strong>{formatDate(selectedUser.status_changed_at)}</strong></div>
            </div>
            <section className="user-management-history">
              <h4><Activity size={16}/> Account history</h4>
              {historyLoading ? <p className="user-management-muted">Loading history…</p> : historyError ? <p className="user-management-error-text">{historyError}</p> : history.length === 0 ? <p className="user-management-muted">No account status changes recorded.</p> : history.map(record => (
                <article key={record.auditId} className="user-management-history-item">
                  <span className="user-management-history-icon"><Clock3 size={15}/></span>
                  <div><strong>{record.action === "ACCOUNT_ACTIVATED" ? "Account activated" : "Account deactivated"}</strong><small>{formatDate(record.performedAt)} · {record.performedByName || record.performedBy}</small><p>{record.reason}</p></div>
                </article>
              ))}
            </section>
            <div className="user-management-status-action">
              <label htmlFor="user-status-reason">Reason for {selectedUser.status === "ACTIVE" ? "deactivation" : "activation"}</label>
              <textarea id="user-status-reason" value={statusReason} onChange={event => setStatusReason(event.target.value)} maxLength={500} rows={3} placeholder="Explain why this account status is changing."/>
              <div className="user-management-reason-footer"><small>{statusReason.length}/500 · Required</small><button type="button" onClick={changeStatus} disabled={saving || !statusReason.trim()} className={selectedUser.status === "ACTIVE" ? "deactivate" : "activate"}>{saving ? "Saving…" : selectedUser.status === "ACTIVE" ? "Deactivate account" : "Activate account"}</button></div>
              <small className="user-management-security-note"><ShieldCheck size={14}/> Changing account status invalidates existing sessions. The user must sign in again.</small>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

export default UserManagement;

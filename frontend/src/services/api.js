import axios from "axios";

const TOKEN_KEY = "resolveit_token";
const USER_KEY = "resolveit_user";

// Use the production API URL from Vercel environment variables.
// Fall back to localhost for local development.
const API = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api",
  headers: { "Content-Type": "application/json" },
});

// Attach JWT to every protected API request.
API.interceptors.request.use(
  (config) => {
    const token = sessionStorage.getItem(TOKEN_KEY);
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  },
  (error) => Promise.reject(error)
);

// Clear expired or invalid authentication sessions.
API.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(USER_KEY);
    }
    return Promise.reject(error);
  }
);

// Authentication helpers
export const getAuthToken = () => sessionStorage.getItem(TOKEN_KEY);

export const getStoredUser = () => {
  try {
    return JSON.parse(sessionStorage.getItem(USER_KEY) || "null");
  } catch {
    return null;
  }
};

export const setAuthSession = ({ token, user }) => {
  sessionStorage.setItem(TOKEN_KEY, token);
  sessionStorage.setItem(USER_KEY, JSON.stringify(user));
};

export const clearAuthSession = () => {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
};

// Authentication APIs
export const registerUser = async (userData) => {
  const response = await API.post("/auth/register", userData);
  return response.data;
};

export const loginUser = async (credentials) => {
  const response = await API.post("/auth/login", credentials);
  const session = response.data.data;
  setAuthSession(session);
  return session;
};

// Ticket APIs
export const getTickets = async () => {
  const response = await API.get("/tickets");
  return response.data;
};

export const getTicketById = async (id) => {
  const response = await API.get(`/tickets/${id}`);
  return response.data;
};

export const createTicket = async (ticketData) => {
  const response = await API.post("/tickets", ticketData);
  return response.data;
};

export const updateTicket = async (id, updatedData) => {
  const response = await API.put(`/tickets/${id}`, updatedData);
  return response.data;
};

export const assignTicket = async (id, assignedTo) => {
  const response = await API.put(`/tickets/${id}/assign`, { assignedTo });
  return response.data;
};

export const deleteTicket = async (id) => {
  const response = await API.delete(`/tickets/${id}`);
  return response.data;
};

// Ticket activity API
export const getTicketActivities = async (id) => {
  const response = await API.get(`/tickets/${id}/activities`);
  return response.data;
};

// Notification APIs
export const getNotifications = async () => {
  const response = await API.get("/notifications");
  return response.data;
};

export const markNotificationRead = async (id) => {
  const response = await API.patch(`/notifications/${id}/read`);
  return response.data;
};

export const markAllNotificationsRead = async () => {
  const response = await API.patch("/notifications/read-all");
  return response.data;
};

// ResolveBot AI chat API. The Axios interceptor attaches the JWT.
export const sendChatMessage = async ({ message, history = [] }) => {
  const response = await API.post("/chat", { message, history });
  return response.data;
};

// Incident Command Center APIs
export const getIncidents = async () => {
  const response = await API.get("/incidents");
  return response.data;
};

export const getIncidentById = async (id) => {
  const response = await API.get(`/incidents/${id}`);
  return response.data;
};

export const confirmIncident = async (id, severity = "P2") => {
  const response = await API.patch(`/incidents/${id}/confirm`, { severity });
  return response.data;
};

export const dismissIncident = async (id) => {
  const response = await API.patch(`/incidents/${id}/dismiss`);
  return response.data;
};

export const updateIncident = async (id, changes) => {
  const response = await API.patch(`/incidents/${id}`, changes);
  return response.data;
};

// Technician management APIs
export const getTechnicians = async () => {
  const response = await API.get("/admin/technicians");
  return response.data;
};

export const updateTechnicianProfile = async (userId, profile) => {
  const response = await API.put(
    `/admin/technicians/${encodeURIComponent(userId)}/profile`,
    profile
  );
  return response.data;
};

export const updateAdminTechnicianAvailability = async (
  userId,
  availabilityStatus
) => {
  const response = await API.patch(
    `/admin/technicians/${encodeURIComponent(userId)}/availability`,
    { availabilityStatus }
  );
  return response.data;
};

export const getMyTechnicianProfile = async () => {
  const response = await API.get("/technicians/me");
  return response.data;
};

export const updateMyAvailability = async (availabilityStatus) => {
  const response = await API.patch("/technicians/me/availability", {
    availabilityStatus,
  });
  return response.data;
};

export default API;

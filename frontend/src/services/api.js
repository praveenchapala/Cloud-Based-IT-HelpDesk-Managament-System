
import axios from "axios";

const TOKEN_KEY = "resolveit_token";
const USER_KEY = "resolveit_user";

// ==========================================
// Axios configuration
// ==========================================

const API = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api",
  headers: { "Content-Type": "application/json" },
});

// Attach JWT to every protected API request.
API.interceptors.request.use(
  (config) => {
    const token = sessionStorage.getItem(TOKEN_KEY);

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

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

// ==========================================
// Authentication helpers
// ==========================================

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

export const setStoredUser = (user) => {
  sessionStorage.setItem(USER_KEY, JSON.stringify(user));
};

export const clearAuthSession = () => {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
};

// ==========================================
// Authentication APIs
// ==========================================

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

export const getProfilePhotoUploadSignature = async () => {
  const response = await API.post("/auth/profile/photo-signature");
  return response.data.data;
};

export const updateMyProfile = async (profileData) => {
  const response = await API.put("/auth/profile", profileData);
  return response.data.data;
};

export const uploadProfilePhotoToCloudinary = async (file, signatureData) => {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("api_key", signatureData.apiKey);
  formData.append("timestamp", String(signatureData.timestamp));
  formData.append("folder", signatureData.folder);
  formData.append("signature", signatureData.signature);

  const response = await fetch(`https://api.cloudinary.com/v1_1/${signatureData.cloudName}/image/upload`, {
    method: "POST",
    body: formData
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result?.error?.message || "Cloudinary upload failed.");
  return result.secure_url;
};

// ==========================================
// Ticket APIs
// ==========================================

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
  const response = await API.put(`/tickets/${id}/assign`, {
    assignedTo,
  });

  return response.data;
};

export const deleteTicket = async (id) => {
  const response = await API.delete(`/tickets/${id}`);
  return response.data;
};

// ==========================================
// Ticket activity API
// ==========================================

export const getTicketActivities = async (id) => {
  const response = await API.get(`/tickets/${id}/activities`);
  return response.data;
};

// ==========================================
// Notification APIs
// ==========================================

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

// ==========================================
// ResolveBot AI chat API
// ==========================================

export const sendChatMessage = async ({ message, history = [] }) => {
  const response = await API.post("/chat", {
    message,
    history,
  });

  return response.data;
};

// ==========================================
// Incident Command Center APIs
// ==========================================

export const getIncidents = async () => {
  const response = await API.get("/incidents");
  return response.data;
};

export const getIncidentById = async (id) => {
  const response = await API.get(`/incidents/${id}`);
  return response.data;
};

export const confirmIncident = async (id, severity = "P2") => {
  const response = await API.patch(`/incidents/${id}/confirm`, {
    severity,
  });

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

// ==========================================
// Technician management APIs
// ==========================================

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

// ==========================================
// Support Engineer Appointment APIs
// ==========================================

// Get appointments assigned to logged-in support engineer.
export const getMyEngineerAppointments = async () => {
  const response = await API.get("/appointments/engineer/my");
  return response.data;
};

// Get a specific appointment assigned to the engineer.
export const getEngineerAppointmentById = async (appointmentId) => {
  const response = await API.get(
    `/appointments/engineer/${encodeURIComponent(appointmentId)}`
  );

  return response.data;
};

// Update appointment status.
export const updateEngineerAppointmentStatus = async (
  appointmentId,
  status
) => {
  const response = await API.patch(
    `/appointments/engineer/${encodeURIComponent(appointmentId)}/status`,
    { status }
  );

  return response.data;
};

// ==========================================
// Employee Appointment Booking APIs
// ==========================================

// Get available appointment slots for a date and category.
export const getAvailableAppointmentSlots = async ({
  date,
  category,
}) => {
  const response = await API.get("/appointments/available-slots", {
    params: {
      date,
      category,
    },
  });

  return response.data;
};

// Book an appointment with a selected support engineer.
export const bookAppointment = async (appointmentData) => {
  const response = await API.post(
    "/appointments",
    appointmentData
  );

  return response.data;
};

// Get appointments belonging to the logged-in employee.
export const getMyAppointments = async () => {
  const response = await API.get("/appointments/my");
  return response.data;
};

// Cancel a confirmed appointment.
export const cancelMyAppointment = async (appointmentId) => {
  const response = await API.patch(
    `/appointments/${encodeURIComponent(appointmentId)}/cancel`
  );

  return response.data;
};

// ==========================================
// Default API export
// ==========================================

export default API;

// Admin analytics dashboard
export const getAnalyticsOverview = async (filters = {}) => {
  const response = await API.get('/analytics/overview', { params: filters });
  return response.data;
};


// Password recovery APIs
export const requestPasswordReset = async (email) => {
  const response = await API.post("/auth/forgot-password", { email });
  return response.data;
};

export const resetPassword = async ({ token, password }) => {
  const response = await API.post("/auth/reset-password", { token, password });
  return response.data;
};


// Knowledge base APIs
export const getKnowledgeArticles = async (params = {}) => {
  const response = await API.get("/knowledge-base/articles", { params });
  return response.data;
};
export const getKnowledgeArticle = async (articleId) => {
  const response = await API.get(`/knowledge-base/articles/${encodeURIComponent(articleId)}`);
  return response.data;
};
export const createKnowledgeArticle = async (article) => {
  const response = await API.post("/knowledge-base/articles", article);
  return response.data;
};
export const updateKnowledgeArticle = async (articleId, changes) => {
  const response = await API.put(`/knowledge-base/articles/${encodeURIComponent(articleId)}`, changes);
  return response.data;
};
export const setKnowledgeArticleStatus = async (articleId, status) => {
  const response = await API.patch(`/knowledge-base/articles/${encodeURIComponent(articleId)}/status`, { status });
  return response.data;
};
export const deleteKnowledgeArticle = async (articleId) => {
  const response = await API.delete(`/knowledge-base/articles/${encodeURIComponent(articleId)}`);
  return response.data;
};
export const rateKnowledgeArticle = async (articleId, helpful) => {
  const response = await API.post(`/knowledge-base/articles/${encodeURIComponent(articleId)}/feedback`, { helpful });
  return response.data;
};

/* IT Service Request Catalog APIs */
export const getServiceCatalog = async () => {
  const response = await API.get("/service-catalog/catalog");
  return response.data;
};
export const submitServiceRequest = async (payload) => {
  const response = await API.post("/service-catalog/requests", payload);
  return response.data;
};
export const getMyServiceRequests = async () => {
  const response = await API.get("/service-catalog/requests/my");
  return response.data;
};
export const getServiceRequestsQueue = async (params = {}) => {
  const response = await API.get("/service-catalog/requests", { params });
  return response.data;
};
export const reviewServiceRequest = async (requestId, payload) => {
  const response = await API.patch(`/service-catalog/requests/${encodeURIComponent(requestId)}`, payload);
  return response.data;
};


// -----------------------------------------------------------------------------
// User lifecycle management (administrator)
// -----------------------------------------------------------------------------

export const getAdminUsers = async () => {
  const response = await API.get("/admin/users");
  return response.data;
};

export const getAdminUser = async (userId) => {
  const response = await API.get(`/admin/users/${encodeURIComponent(userId)}`);
  return response.data;
};

export const updateAdminUserStatus = async (userId, payload) => {
  const response = await API.patch(
    `/admin/users/${encodeURIComponent(userId)}/status`,
    payload
  );
  return response.data;
};

export const getAdminUserLifecycleHistory = async (userId) => {
  const response = await API.get(
    `/admin/users/${encodeURIComponent(userId)}/history`
  );
  return response.data;
};


// Employee personal analytics
export const getMyAnalytics = async (filters = {}) => {
  const response = await API.get("/analytics/me", { params: filters });
  return response.data;
};


// ==========================================
// Employee Feedback APIs
// ==========================================
export const submitTicketFeedback = async (ticketId, feedback) => {
  const response = await API.post(`/feedback/tickets/${encodeURIComponent(ticketId)}`, feedback);
  return response.data;
};
export const submitGeneralFeedback = async (feedback) => {
  const response = await API.post("/feedback/general", feedback);
  return response.data;
};
export const getMyFeedback = async () => {
  const response = await API.get("/feedback/my");
  return response.data;
};
export const getAdminFeedback = async () => {
  const response = await API.get("/feedback/admin");
  return response.data;
};
export const getFeedbackOverview = async () => {
  const response = await API.get("/feedback/admin/overview");
  return response.data;
};
export const getFeedbackInsights = async () => {
  const response = await API.get("/feedback/admin/insights");
  return response.data;
};
export const getFeedbackActions = async () => {
  const response = await API.get("/feedback/admin/actions");
  return response.data;
};
export const createFeedbackAction = async (action) => {
  const response = await API.post("/feedback/admin/actions", action);
  return response.data;
};
export const updateFeedbackStatus = async (feedbackId, status) => {
  const response = await API.patch(`/feedback/admin/${encodeURIComponent(feedbackId)}/status`, { status });
  return response.data;
};
export const updateFeedbackAction = async (actionId, updates) => {
  const response = await API.patch(`/feedback/admin/actions/${encodeURIComponent(actionId)}`, updates);
  return response.data;
};

export const submitFeedbackFollowup = async (feedbackId, outcome, comment = "") => {
  const response = await API.post(`/feedback/${encodeURIComponent(feedbackId)}/follow-up`, { outcome, comment });
  return response.data;
};

/* IT Asset Management APIs */
export const getAssets = async (params = {}) => (await API.get("/assets", { params })).data;
export const getAssetById = async (assetId) => (await API.get(`/assets/${encodeURIComponent(assetId)}`)).data;
export const createAsset = async (payload) => (await API.post("/assets", payload)).data;
export const updateAsset = async (assetId, payload) => (await API.patch(`/assets/${encodeURIComponent(assetId)}`, payload)).data;
export const assignAsset = async (assetId, payload) => (await API.post(`/assets/${encodeURIComponent(assetId)}/assign`, payload)).data;
export const returnAsset = async (assetId, payload = {}) => (await API.post(`/assets/${encodeURIComponent(assetId)}/return`, payload)).data;
export const addAssetMaintenance = async (assetId, payload) => (await API.post(`/assets/${encodeURIComponent(assetId)}/maintenance`, payload)).data;
export const getMyAssets = async () => (await API.get("/assets/my")).data;
export const retireAsset = async (assetId, reason) => (await API.post(`/assets/${encodeURIComponent(assetId)}/retire`, { reason })).data;

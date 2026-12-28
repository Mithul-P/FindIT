/**
 * Tiny API client. All calls go to `/api/...` which Vite proxies to the
 * backend in dev and nginx proxies in Docker. Set VITE_API_URL to point
 * somewhere else (e.g. https://api.example.com).
 */
const BASE = import.meta.env.VITE_API_URL || "";

export function getToken() {
  return localStorage.getItem("findit_token");
}
export function setToken(t) {
  if (t) localStorage.setItem("findit_token", t);
  else localStorage.removeItem("findit_token");
}

async function request(path, { method = "GET", body, form, auth = true } = {}) {
  const headers = {};
  if (auth && getToken()) headers.Authorization = `Bearer ${getToken()}`;
  let payload;
  if (form) payload = form; // FormData: browser sets multipart boundary
  else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(BASE + path, { method, headers, body: payload });
  } catch {
    throw new Error("Can't reach FindIt right now. Check your connection and try again.");
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // The login ran out, or the password was changed somewhere else.
    if (res.status === 401 && headers.Authorization) window.dispatchEvent(new Event("findit:signed-out"));
    const msg = typeof data.detail === "string" ? data.detail
      : data.detail?.[0]?.msg?.replace(/^Value error, /, "") || "Something went wrong. Try again in a moment.";
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  // auth
  register: (b) => request("/api/auth/register", { method: "POST", body: b, auth: false }),
  login: (b) => request("/api/auth/login", { method: "POST", body: b, auth: false }),
  me: () => request("/api/auth/me"),
  verifyEmail: (email, code) => request("/api/auth/verify-email", { method: "POST", body: { email, code }, auth: false }),
  resendCode: (email) => request("/api/auth/resend-code", { method: "POST", body: { email }, auth: false }),
  forgotPassword: (email) => request("/api/auth/forgot-password", { method: "POST", body: { email }, auth: false }),
  resetPassword: (token, password) => request("/api/auth/reset-password", { method: "POST", body: { token, password }, auth: false }),
  // items
  categories: () => request("/api/items/categories", { auth: false }),
  items: (params = {}) => request("/api/items?" + new URLSearchParams(params)),
  myItems: () => request("/api/items/mine"),
  item: (id) => request(`/api/items/${id}`),
  createItem: (data, files) => {
    const fd = new FormData();
    fd.append("data", JSON.stringify(data));
    (files || []).forEach((f) => fd.append("photos", f));
    return request("/api/items", { method: "POST", form: fd });
  },
  updateItem: (id, data, files, removeIds = []) => {
    const fd = new FormData();
    fd.append("data", JSON.stringify(data));
    fd.append("remove_photo_ids", JSON.stringify(removeIds));
    (files || []).forEach((f) => fd.append("photos", f));
    return request(`/api/items/${id}`, { method: "PUT", form: fd });
  },
  deleteItem: (id) => request(`/api/items/${id}`, { method: "DELETE" }),
  resolveItem: (id) => request(`/api/items/${id}/resolve`, { method: "POST" }),
  itemMatches: (id) => request(`/api/items/${id}/matches`),
  runMatches: (id) => request(`/api/items/${id}/matches/run`, { method: "POST" }),
  // matches / chat / claims
  myMatches: () => request("/api/matches/mine"),
  match: (id) => request(`/api/matches/${id}`),
  messages: (id) => request(`/api/matches/${id}/messages`),
  sendMessage: (id, body) => request(`/api/matches/${id}/messages`, { method: "POST", body: { body } }),
  claims: (id) => request(`/api/matches/${id}/claims`),
  createClaim: (id, b) => request(`/api/matches/${id}/claims`, { method: "POST", body: b }),
  decideClaim: (mid, cid, b) => request(`/api/matches/${mid}/claims/${cid}/decide`, { method: "POST", body: b }),
  // notifications
  notifications: () => request("/api/notifications"),
  unread: () => request("/api/notifications/unread-count"),
  markRead: (id) => request(`/api/notifications/${id}/read`, { method: "POST" }),
  markAllRead: () => request("/api/notifications/read-all", { method: "POST" }),
  // admin
  adminStats: () => request("/api/admin/stats"),
  adminItems: (status = "all") => request(`/api/admin/items?status=${status}`),
  adminMatches: () => request("/api/admin/matches"),
  adminClaims: () => request("/api/admin/claims"),
  adminUsers: () => request("/api/admin/users"),
  adminRemove: (id) => request(`/api/admin/items/${id}`, { method: "DELETE" }),
  adminResolve: (id) => request(`/api/admin/items/${id}/resolve`, { method: "POST" }),
  adminRematch: () => request("/api/admin/rematch", { method: "POST" }),
  health: () => request("/api/health", { auth: false }),
};

export const photoSrc = (url) => (url?.startsWith("http") ? url : BASE + url);

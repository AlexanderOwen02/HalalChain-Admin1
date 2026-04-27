import axios from "axios";

const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

// withCredentials sends the HttpOnly auth cookies on every request automatically.
// No token ever touches localStorage.
const api = axios.create({
  baseURL:         BASE_URL,
  withCredentials: true,
});

let refreshing = false;
let queue      = [];

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const orig = err.config;

    if (
      err.response?.status === 401 &&
      err.response?.data?.code === "TOKEN_EXPIRED" &&
      !orig._retry
    ) {
      if (refreshing) {
        return new Promise((resolve, reject) =>
          queue.push({ resolve, reject })
        ).then(() => api(orig));
      }

      orig._retry = true;
      refreshing  = true;

      try {
        // The refresh token is in the HttpOnly cookie — no body payload needed.
        await axios.post(`${BASE_URL}/auth/refresh`, {}, { withCredentials: true });
        refreshing = false;
        queue.forEach(({ resolve }) => resolve());
        queue = [];
        return api(orig);
      } catch (_) {
        refreshing = false;
        queue.forEach(({ reject }) => reject(_));
        queue = [];
        // Tell AuthContext to clear user state before navigating away
        window.dispatchEvent(new CustomEvent("auth:session-expired"));
        window.location.href = "/login";
      }
    }

    return Promise.reject(err);
  }
);

export function apiErrorMessage(err) {
  return (
    err?.response?.data?.error  ||
    err?.response?.data?.message ||
    err?.message                 ||
    "An unexpected error occurred."
  );
}

export const authAPI = {
  register: (d) => api.post("/auth/register", d),
  login:    (d) => api.post("/auth/login", d),
  refresh:  ()  => api.post("/auth/refresh", {}),
  logout:   ()  => api.post("/auth/logout", {}),
  me:       ()  => api.get("/auth/me"),
};

export const productAPI = {
  list:           (params)   => api.get("/products", { params }),
  browse:         (params)   => api.get("/products/browse", { params }),
  get:            (id)       => api.get(`/products/${id}`),
  create:         (data)     => api.post("/products", data),
  updateStatus:   (id, data) => api.patch(`/products/${id}/status`, data),
  getApproveData: (id)       => api.get(`/products/${id}/approve-data`),
  approveOnChain: (id, data) => api.post(`/products/${id}/approve-onchain`, data),
  resubmit:       (id, data) => api.post(`/products/${id}/resubmit`, data),
  remove:         (id, data) => api.delete(`/products/${id}`, { data }),
  renew:          (id, data) => api.post(`/products/${id}/renew`, data || {}),
};

export const reportAPI = {
  list:   (params)   => api.get("/reports", { params }),
  get:    (id)       => api.get(`/reports/${id}`),
  create: (data)     => api.post("/reports", data),
  action: (id, data) => api.patch(`/reports/${id}/action`, data),
};

export const certAPI = {
  get:              (code) => api.get(`/certificates/${code}`),
  history:          (code) => api.get(`/certificates/${code}/all`),
  downloadPDF:      (code) => api.get(`/certificates/${code}/pdf`, { responseType: "blob" }),
  verifyBlockchain: (code) => api.get(`/certificates/${code}/blockchain-verify`),
};

export const publicAPI = {
  verify:  (code) => api.get(`/public/verify/${encodeURIComponent(code)}`),
  history: (code) => api.get(`/public/products/${encodeURIComponent(code)}/history`),
};

export default api;
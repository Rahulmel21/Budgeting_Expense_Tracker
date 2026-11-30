import axios from "axios";

// Sets the base URL so all frontend requests go straight to the FastAPI backend
const api = axios.create({
  baseURL: "http://localhost:8000",
});

// Adds the user's saved token to every request so the backend knows who is logged in
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;
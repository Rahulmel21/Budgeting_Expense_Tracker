import { useState } from "react";
import api from "../api/client";
import "./Login.css";

export default function Login({ onLoginSuccess }) {
  const [isLoginMode, setIsLoginMode] = useState(true);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Sends the login or registration details to the backend and saves the token if login works
  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setMessage("");

    try {
      if (isLoginMode) {
        const response = await api.post("/login", { username, password });
        localStorage.setItem("token", response.data.access_token);
        localStorage.setItem("userId", response.data.user_id);
        onLoginSuccess();
      } else {
        await api.post("/register", { username, password, email });
        setMessage("Account created. You can now log in.");
        setIsLoginMode(true);
        setPassword("");
      }
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(detail || "Something went wrong. Please try again.");
    }
  }

  // Switches the form between login and creating an account
  function toggleMode() {
    setIsLoginMode(!isLoginMode);
    setError("");
    setMessage("");
  }

  return (
    <div className="login-box">
      <h2>{isLoginMode ? "Login to Tracker" : "Create an Account"}</h2>

      {error && <p className="login-error">{error}</p>}
      {message && <p className="login-message">{message}</p>}

      <form onSubmit={handleSubmit} className="login-form">
        <div className="form-group">
          <label htmlFor="username">Username</label>
          <input
            id="username"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
        </div>

        {!isLoginMode && (
          <div className="form-group">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
        )}

        <div className="form-group">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        <button type="submit" className="submit-btn">
          {isLoginMode ? "Login" : "Register"}
        </button>
      </form>

      <p className="toggle-text">
        {isLoginMode ? "Don't have an account? " : "Already have an account? "}
        <button type="button" onClick={toggleMode} className="toggle-btn">
          {isLoginMode ? "Register here" : "Login here"}
        </button>
      </p>
    </div>
  );
}
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { FaArrowLeft, FaEye, FaEyeSlash } from "react-icons/fa";
import axios from "axios";
import AuthService from "../../services/AuthService";
import { notify } from "../../components/ToastProvider";

import logo from "../../assets/images/logo.jpeg";
import loginImage from "../../assets/images/loginportal.jpeg";

const LoginPortal = () => {
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [twoFactor, setTwoFactor] = useState(null);
  const [otp, setOtp] = useState("");
  const finishLogin = (data) => {
    const token = data.token || data.accessToken;
    const role = String(data.role || data.user?.role || "").toLowerCase();
    if (token) { localStorage.setItem("token", token); axios.defaults.headers.common.Authorization = `Bearer ${token}`; }
    if (data.user) localStorage.setItem("user", JSON.stringify(data.user));
    if (!['admin', 'doctor', 'worker'].includes(role)) throw new Error("Your account does not have a recognised role.");
    localStorage.setItem("role", role); notify.success("Login successful. Welcome back!"); navigate(`/${role}/dashboard`, { replace: true });
  };
  const findLocalFallbackMatch = (normalizedEmail, rawPassword) => {
    const trimmedPassword = String(rawPassword || "").trim();
    const adminSettings = (() => {
      try { return JSON.parse(localStorage.getItem("healthsync_admin_settings") || "{}"); } catch { return {}; }
    })();
    const adminEmails = new Set([
      "healthsyncproject3502@gmail.com",
      "admin@healthsync.com",
      "navaneetham790@gmail.com",
      ...(adminSettings.email ? [String(adminSettings.email).trim().toLowerCase()] : [])
    ]);
    if (adminEmails.has(normalizedEmail)) {
      const validPasswords = ["admin123", ...(adminSettings.newPassword ? [String(adminSettings.newPassword).trim()] : [])];
      if (!validPasswords.includes(trimmedPassword)) return { emailMatched: true, payload: null };
      return {
        emailMatched: true,
        payload: {
          token: "admin-token-" + Date.now(),
          role: "admin",
          user: { id: 999, email: normalizedEmail, fullName: adminSettings.name || "Administrator", role: "admin" }
        }
      };
    }

    const localDoctors = (() => {
      try {
        const parsed = JSON.parse(localStorage.getItem("healthsync_admin_doctors") || "[]");
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    })();
    const matchedDoctor = localDoctors.find(
      (d) => String(d?.email || "").trim().toLowerCase() === normalizedEmail
    );
    const isBuiltInDoctor =
      normalizedEmail === "717824i335@kce.ac.in" || normalizedEmail === "doctor@healthsync.com";
    if (isBuiltInDoctor || matchedDoctor) {
      const validDoctorPasswords = [
        ...(isBuiltInDoctor ? ["doctornavaneetha", "doctor123"] : []),
        ...(matchedDoctor?.password ? [String(matchedDoctor.password).trim()] : [])
      ];
      if (!validDoctorPasswords.includes(trimmedPassword)) return { emailMatched: true, payload: null };
      return {
        emailMatched: true,
        payload: {
          token: "doctor-token-" + Date.now(),
          role: "doctor",
          user: {
            id: matchedDoctor?.id || 1,
            email: matchedDoctor?.email || "717824i335@kce.ac.in",
            fullName: matchedDoctor?.fullName || matchedDoctor?.name || "Navaneetha M",
            doctorId: matchedDoctor?.doctorId || "DR001",
            doctorCode: matchedDoctor?.doctorCode || matchedDoctor?.doctorId || "DR001",
            role: "doctor"
          }
        }
      };
    }

    const localRegistry = (() => {
      try { return JSON.parse(localStorage.getItem("healthsync_registered_workers") || "{}"); } catch { return {}; }
    })();
    const matchedWorker = Object.values(localRegistry).find(
      (w) => w && typeof w === "object" && String(w.email || "").trim().toLowerCase() === normalizedEmail
    );
    const isBuiltInWorker =
      normalizedEmail === "717824f108@gmail.com" ||
      normalizedEmail === "bavana@gmail.com" ||
      normalizedEmail === "bavanasrivelan@gmail.com" ||
      normalizedEmail === "worker@healthsync.com";
    if (isBuiltInWorker || matchedWorker) {
      const validWorkerPasswords = [
        ...(isBuiltInWorker ? ["workerbavana", "worker123"] : []),
        ...(matchedWorker?.password ? [String(matchedWorker.password).trim()] : [])
      ];
      if (!validWorkerPasswords.includes(trimmedPassword)) return { emailMatched: true, payload: null };
      const registered = matchedWorker || localRegistry["MW001"] || localRegistry["717824f108@gmail.com"] || {};
      return {
        emailMatched: true,
        payload: {
          token: "worker-token-" + Date.now(),
          role: "worker",
          user: {
            id: registered.id || 15,
            email: registered.email || "717824f108@gmail.com",
            fullName: registered.fullName || "Bavana",
            workerCode: registered.workerCode || "MW001",
            role: "worker",
            phone: registered.phone || "9876543210",
            age: registered.age || 25,
            riskLevel: registered.riskLevel || "LOW",
            address: registered.address || "Coimbatore, Tamil Nadu",
            ...registered
          }
        }
      };
    }

    return { emailMatched: false, payload: null };
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const normalizedEmail = form.email.trim().toLowerCase();
    const trimmedPassword = form.password.trim();
    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail) || trimmedPassword.length < 6) {
      notify.warning("Enter a valid email address and a password of at least 6 characters.");
      return;
    }
    setSubmitting(true);

    const isAdmin =
      normalizedEmail === "healthsyncproject3502@gmail.com" ||
      normalizedEmail === "admin@healthsync.com" ||
      normalizedEmail === "navaneetham790@gmail.com";
    const isDoctor = normalizedEmail.includes("doctor") || normalizedEmail === "717824i335@kce.ac.in";
    const isWorker =
      normalizedEmail.includes("worker") ||
      normalizedEmail === "717824f108@gmail.com" ||
      normalizedEmail === "bavana@gmail.com" ||
      normalizedEmail === "bavanasrivelan@gmail.com" ||
      normalizedEmail === "mw001";

    const admin2Fa = localStorage.getItem("healthsync-admin-twofactor");
    const doctor2Fa = localStorage.getItem("healthsync-doctor-twofactor");
    const worker2Fa = localStorage.getItem("healthsync-worker-twofactor");

    let is2FaOff = true;
    if (isAdmin) {
      is2FaOff = admin2Fa !== "true";
    } else if (isDoctor) {
      is2FaOff = doctor2Fa !== "true";
    } else if (isWorker) {
      is2FaOff = worker2Fa !== "true";
    }

    try {
      const loginPayload = {
        email: normalizedEmail,
        password: trimmedPassword,
        skipTwoFactor: is2FaOff ? "true" : "false"
      };
      const { data } = await AuthService.login(loginPayload);
      if (data.twoFactorRequired) {
        if (!is2FaOff) {
          setTwoFactor({ loginToken: data.loginToken, email: data.email });
          setOtp("");
          notify.success("Verification code sent to your email.");
          return;
        }
        const localMatch = findLocalFallbackMatch(normalizedEmail, trimmedPassword);
        if (localMatch.payload) {
          finishLogin(localMatch.payload);
          return;
        }
      }
      finishLogin(data);
    } catch (error) {
      const isBackendUnavailable =
        !error.response ||
        error.code === "ERR_NETWORK" ||
        error.code === "ECONNABORTED" ||
        error.response.status >= 500;

      if (isBackendUnavailable) {
        const localMatch = findLocalFallbackMatch(normalizedEmail, trimmedPassword);
        if (localMatch.payload) {
          finishLogin(localMatch.payload);
          return;
        }
        if (localMatch.emailMatched) {
          notify.error("Invalid email or password.");
          return;
        }
      }
      const message =
        error.response?.data?.message ||
        (error.code === "ERR_NETWORK" || error.code === "ECONNABORTED"
          ? "Cannot reach the authentication server (timed out). Use a registered demo email or start the backend services."
          : "Unable to sign in. Please check your details.");
      notify.error(message);
    } finally {
      setSubmitting(false);
    }
  };
  const verifyTwoFactor = async (event) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(otp)) { notify.warning("Enter the 6-digit verification code."); return; }
    setSubmitting(true);
    try { const { data } = await AuthService.verifyTwoFactor(twoFactor.loginToken, otp); finishLogin(data); }
    catch (error) { notify.error(error.response?.data?.message || "Unable to verify the code."); }
    finally { setSubmitting(false); }
  };
  const handleForgotPassword = async () => {
    const email = form.email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      notify.warning("Enter your registered email address first.");
      return;
    }
    setSendingReset(true);
    try {
      await AuthService.forgotPassword(email);
      notify.success(`Password reset link sent to ${email}.`);
    } catch (error) {
      notify.error(error.response?.data?.message || "Email address not registered. Please try again.");
    } finally {
      setSendingReset(false);
    }
  };

  return (
    <div className="login-portal">

      {/* Left Side */}
      <div className="portal-left">

        <button
          className="back-btn"
          onClick={() => navigate("/")}
        >
          <FaArrowLeft />
        </button>

        <div className="logo-section">

          <img
            src={logo}
            alt="HealthSync"
            className="logo-img"
          />

          <div>
            <h1>HealthSync</h1>
            <p>Healthy Records, Stronger Lives</p>
          </div>

        </div>

        <h2>
          Digital Health Record <br />
          Management System
        </h2>

        {twoFactor ? <form className="login-card unified-login" onSubmit={verifyTwoFactor} noValidate>
          <h3>Email verification</h3><p className="two-factor-help">A 6-digit code was sent to <strong>{twoFactor.email}</strong>. It expires in 5 minutes.</p>
          <label htmlFor="two-factor-otp">Verification code</label><input id="two-factor-otp" inputMode="numeric" autoComplete="one-time-code" maxLength="6" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} placeholder="Enter 6-digit code" autoFocus />
          <button className="login-btn" disabled={submitting}>{submitting ? "Verifying..." : "Verify and sign in"}</button><button type="button" className="forgot-password" onClick={() => setTwoFactor(null)} disabled={submitting}>Back to login</button>
        </form> : <form className="login-card unified-login" onSubmit={handleSubmit} noValidate>
          <h3>Sign in to your account</h3><label htmlFor="login-email">Email address</label>
          <input id="login-email" type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" required />
          <label htmlFor="login-password">Password</label><div className="password-box"><input id="login-password" type={showPassword ? "text" : "password"} autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Enter your password" required /><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <FaEyeSlash /> : <FaEye />}</button></div>
          <button className="login-btn" disabled={submitting}>{submitting ? "Signing in..." : "Login"}</button><button type="button" className="forgot-password" disabled={sendingReset} onClick={handleForgotPassword}>{sendingReset ? "Sending reset link..." : "Forgot password?"}</button>
        </form>}

      </div>

      {/* Right Side */}

      <div className="portal-right">

        <div className="circle-bg"></div>

        <div className="image-card">

          <img
            src={loginImage}
            alt="Login"
          />

        </div>

      </div>

    </div>
  );
};

export default LoginPortal;

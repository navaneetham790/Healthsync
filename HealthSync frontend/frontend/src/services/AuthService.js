import axios from "axios";

const BASE_URL = "/api/auth";
const AUTH_TIMEOUT_MS = 8000;

const AuthService = {

    login(data) {
        return axios.post(`${BASE_URL}/login`, data, { timeout: AUTH_TIMEOUT_MS });
    },

    adminLogin(data) {
        return axios.post(`${BASE_URL}/admin/login`, data, { timeout: AUTH_TIMEOUT_MS });
    },

    doctorLogin(data) {
        return axios.post(`${BASE_URL}/doctor/login`, data, { timeout: AUTH_TIMEOUT_MS });
    },

    workerLogin(data) {
        return axios.post(`${BASE_URL}/worker/login`, data, { timeout: AUTH_TIMEOUT_MS });
    },

    forgotPassword(email) {
        return axios.post(`${BASE_URL}/forgot-password`, { email }, { timeout: AUTH_TIMEOUT_MS });
    },

    resetPassword(token, newPassword) {
        return axios.post(`${BASE_URL}/reset-password`, { token, newPassword }, { timeout: AUTH_TIMEOUT_MS });
    },

    sendEmailOtp(email) {
        return axios.post(`${BASE_URL}/email-otp/send`, { email }, { timeout: 12000 });
    },

    verifyEmailOtp(email, otp) {
        return axios.post(`${BASE_URL}/email-otp/verify`, { email, otp }, { timeout: 12000 });
    },

    verifyTwoFactor(loginToken, otp) {
        return axios.post(`${BASE_URL}/2fa/verify`, { loginToken, otp }, { timeout: 12000 });
    }

};

export default AuthService;

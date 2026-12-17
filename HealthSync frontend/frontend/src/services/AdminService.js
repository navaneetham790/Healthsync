import axios from "axios";
import fallbackHospitals from "../assets/datasets/hospitals.json";
import {
    getAllLocalAppointments,
    getAllLocalHealthRecords,
    getAllLocalPrescriptions,
} from "../utils/clinicalStorage";

const BASE_URL = "/api/admin";
const ADMIN_TIMEOUT_MS = 4500;

const DOCTORS_KEY = "healthsync_admin_doctors";
const WORKERS_KEY = "healthsync_registered_workers";
const AUDIT_LOGS_KEY = "healthsync_admin_audit_logs";
const ADMIN_PROFILE_KEY = "healthsync_admin_profile";
const ADMIN_SETTINGS_KEY = "healthsync_admin_settings";
const DOCTOR_APPLICATIONS_KEY = "healthsync_doctor_applications";

const DEFAULT_DOCTOR = {
    id: 1,
    doctorId: "DR001",
    doctorCode: "DR001",
    fullName: "Navaneetha M",
    email: "717824i335@kce.ac.in",
    phone: "9856324710",
    specialization: "Cardiology",
    hospital: "A.M. Hospital",
    createdAt: "2026-09-20T09:00:00",
};

const DEFAULT_WORKER = {
    id: 15,
    workerCode: "MW001",
    fullName: "Bavana",
    email: "717824f108@gmail.com",
    phone: "9876543210",
    age: 25,
    diseases: "Acute Upper Respiratory Tract Infection",
    healthHistory: "Viral fever treated with Paracetamol",
    riskLevel: "LOW",
    address: "Coimbatore, Tamil Nadu",
    createdAt: "2026-09-20T09:30:00",
};

const DEFAULT_ADMIN_PROFILE = {
    name: "Administrator",
    email: "healthsyncproject3502@gmail.com",
    role: "Admin",
    department: "HealthSync",
    mobile: "9876543210",
    location: "Chennai",
    experience: "5 Years",
    status: "Active",
};

const DEFAULT_ADMIN_SETTINGS = {
    name: "Administrator",
    email: "healthsyncproject3502@gmail.com",
    phone: "9876543210",
    profilePicture: "",
    twoFactor: false,
    emailNotifications: true,
    pushNotifications: true,
    smsNotifications: false,
    theme: "light",
    language: "English",
    timeZone: "Asia/Kolkata",
    privacyMode: true,
    activeSessions: 1,
};

function readJson(key, fallback) {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
    } catch {
        return fallback;
    }
}

function writeJson(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Ignore storage quota errors in restricted browsers.
    }
}

function shouldFallback(error) {
    return (
        !error?.response ||
        error.code === "ERR_NETWORK" ||
        error.code === "ECONNABORTED" ||
        error.response.status >= 500
    );
}

async function withFallback(requestFn, fallbackFn) {
    try {
        return await requestFn();
    } catch (error) {
        if (!shouldFallback(error)) throw error;
        return { data: fallbackFn() };
    }
}

function getLocalDoctorsList() {
    const stored = readJson(DOCTORS_KEY, null);
    if (Array.isArray(stored) && stored.length > 0) return stored;
    writeJson(DOCTORS_KEY, [DEFAULT_DOCTOR]);
    return [DEFAULT_DOCTOR];
}

function getLocalWorkersList() {
    const registry = readJson(WORKERS_KEY, {});
    const map = new Map();
    map.set("MW001", { ...DEFAULT_WORKER });
    Object.values(registry).forEach((entry) => {
        if (!entry || typeof entry !== "object") return;
        const code = String(entry.workerCode || `MW${entry.id || ""}`).toUpperCase();
        if (!code) return;
        const existing = map.get(code) || {};
        map.set(code, { ...existing, ...entry, workerCode: code });
    });
    return Array.from(map.values());
}

function appendLocalAuditLog(action, details, role = "admin") {
    const logs = getLocalAuditLogs();
    logs.unshift({
        id: Date.now(),
        role,
        user: role,
        action,
        details,
        timestamp: new Date().toISOString(),
    });
    writeJson(AUDIT_LOGS_KEY, logs.slice(0, 50));
}

function getLocalAuditLogs() {
    const stored = readJson(AUDIT_LOGS_KEY, null);
    if (Array.isArray(stored) && stored.length > 0) return stored;
    const now = Date.now();
    const initial = [
        {
            id: 1,
            role: "admin",
            action: "Admin Logged In",
            details: "Administrator signed in to HealthSync portal",
            timestamp: new Date(now - 60000).toISOString(),
        },
        {
            id: 2,
            role: "doctor",
            action: "Clinical Record Updated",
            details: "Dr. Navaneetha M (DR001) recorded visit notes for Bavana (MW001)",
            timestamp: new Date(now - 3600000).toISOString(),
        },
        {
            id: 3,
            role: "worker",
            action: "Worker Profile Verified",
            details: "Bavana (MW001) digital health QR profile active",
            timestamp: new Date(now - 7200000).toISOString(),
        },
    ];
    writeJson(AUDIT_LOGS_KEY, initial);
    return initial;
}

function buildFallbackAnalytics() {
    const doctors = getLocalDoctorsList();
    const workers = getLocalWorkersList();
    const appointments = getAllLocalAppointments();
    const prescriptions = getAllLocalPrescriptions();
    const records = getAllLocalHealthRecords();

    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const now = new Date();
    const monthlyRegistrations = [];
    for (let i = 5; i >= 0; i--) {
        const target = new Date(now.getFullYear(), now.getMonth() - i, 1);
        let count = 0;
        [...workers, ...doctors].forEach((item) => {
            if (!item.createdAt) return;
            const dt = new Date(item.createdAt);
            if (!Number.isNaN(dt.getTime()) && dt.getFullYear() === target.getFullYear() && dt.getMonth() === target.getMonth()) {
                count++;
            }
        });
        if (i === 0 && count === 0) {
            count = doctors.length + workers.length;
        }
        monthlyRegistrations.push({ month: months[target.getMonth()], count });
    }

    const riskCounts = { LOW: 0, MEDIUM: 0, HIGH: 0 };
    workers.forEach((w) => {
        const level = String(w.riskLevel || "LOW").toUpperCase();
        if (riskCounts[level] !== undefined) riskCounts[level]++;
    });

    return {
        totalDoctors: doctors.length,
        totalWorkers: workers.length,
        appointments: appointments.length,
        prescriptions: Math.max(prescriptions.length, records.length > 0 ? 1 : 0),
        monthlyRegistrations,
        riskOverview: [
            { riskLevel: "LOW", count: riskCounts.LOW },
            { riskLevel: "MEDIUM", count: riskCounts.MEDIUM },
            { riskLevel: "HIGH", count: riskCounts.HIGH },
        ],
    };
}

function buildFallbackReports() {
    const analytics = buildFallbackAnalytics();
    const today = new Date().toISOString().slice(0, 10);
    const low = analytics.riskOverview.find((r) => r.riskLevel === "LOW")?.count || 0;
    const med = analytics.riskOverview.find((r) => r.riskLevel === "MEDIUM")?.count || 0;
    const high = analytics.riskOverview.find((r) => r.riskLevel === "HIGH")?.count || 0;
    return [
        {
            id: "REP001",
            type: "RISK_ANALYSIS",
            title: "Worker Risk Distribution Report",
            date: today,
            status: "COMPLETED",
            details: `Total assessed: ${low + med + high} (Low: ${low}, Medium: ${med}, High: ${high})`,
        },
        {
            id: "REP002",
            type: "SYSTEM_SUMMARY",
            title: "HealthSync System Activity Summary",
            date: today,
            status: "COMPLETED",
            details: `Registered Doctors: ${analytics.totalDoctors}, Workers: ${analytics.totalWorkers}, Appointments: ${analytics.appointments}, Prescriptions: ${analytics.prescriptions}`,
        },
    ];
}

function createSimplePdfBlob(title, lines) {
    const escapePdf = (text) => String(text).replace(/[()\\]/g, "\\$&");
    const contentLines = [
        "BT",
        "/F1 14 Tf",
        "50 760 Td",
        `(${escapePdf(title)}) Tj`,
        "/F1 10 Tf",
        ...lines.map((line) => `0 -18 Td (${escapePdf(line)}) Tj`),
        "ET",
    ].join("\n");

    const objects = [
        "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
        "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
        "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj",
        `4 0 obj << /Length ${contentLines.length} >> stream\n${contentLines}\nendstream endobj`,
        "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
    ];
    let pdf = "%PDF-1.4\n";
    const offsets = [0];
    objects.forEach((obj) => {
        offsets.push(pdf.length);
        pdf += obj + "\n";
    });
    const xrefStart = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    offsets.slice(1).forEach((offset) => {
        pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
    });
    pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
    return new Blob([pdf], { type: "application/pdf" });
}

const AdminService = {
    createDoctor(data) {
        return withFallback(
            () => axios.post(`${BASE_URL}/doctor`, data, { timeout: ADMIN_TIMEOUT_MS }),
            () => {
                const doctors = getLocalDoctorsList();
                const created = {
                    ...data,
                    id: Date.now(),
                    doctorId: data.doctorId || `DR${String(doctors.length + 1).padStart(3, "0")}`,
                    createdAt: new Date().toISOString(),
                };
                doctors.push(created);
                writeJson(DOCTORS_KEY, doctors);
                appendLocalAuditLog("Doctor Created", `${created.fullName || created.email} added to HealthSync`);
                return created;
            }
        );
    },

    getDoctors(search = "") {
        return withFallback(
            () => axios.get(`${BASE_URL}/doctors`, { params: search ? { search } : {}, timeout: ADMIN_TIMEOUT_MS }),
            () => {
                const list = getLocalDoctorsList();
                const q = search.trim().toLowerCase();
                if (!q) return list;
                return list.filter(
                    (d) =>
                        String(d.doctorId || d.id).toLowerCase().includes(q) ||
                        String(d.fullName || d.name || "").toLowerCase().includes(q)
                );
            }
        );
    },

    inviteDoctorApplication(data) {
        return withFallback(
            () => axios.post(`${BASE_URL}/doctor-applications/invite`, data, { timeout: ADMIN_TIMEOUT_MS }),
            () => {
                const apps = readJson(DOCTOR_APPLICATIONS_KEY, []);
                const item = {
                    id: Date.now(),
                    fullName: data.fullName || "",
                    email: data.email,
                    status: "INVITED",
                    expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
                };
                apps.unshift(item);
                writeJson(DOCTOR_APPLICATIONS_KEY, apps);
                return item;
            }
        );
    },

    getDoctorApplications() {
        return withFallback(
            () => axios.get(`${BASE_URL}/doctor-applications`, { timeout: ADMIN_TIMEOUT_MS }),
            () => readJson(DOCTOR_APPLICATIONS_KEY, [])
        );
    },

    approveDoctorApplication(id) {
        return withFallback(
            () => axios.post(`${BASE_URL}/doctor-applications/${id}/approve`, null, { timeout: ADMIN_TIMEOUT_MS }),
            () => {
                const apps = readJson(DOCTOR_APPLICATIONS_KEY, []).map((a) =>
                    String(a.id) === String(id) ? { ...a, status: "APPROVED" } : a
                );
                writeJson(DOCTOR_APPLICATIONS_KEY, apps);
                return { message: "Application approved." };
            }
        );
    },

    rejectDoctorApplication(id, reason) {
        return withFallback(
            () => axios.post(`${BASE_URL}/doctor-applications/${id}/reject`, { reason }, { timeout: ADMIN_TIMEOUT_MS }),
            () => {
                const apps = readJson(DOCTOR_APPLICATIONS_KEY, []).map((a) =>
                    String(a.id) === String(id) ? { ...a, status: "REJECTED", rejectionReason: reason } : a
                );
                writeJson(DOCTOR_APPLICATIONS_KEY, apps);
                return { message: "Application rejected." };
            }
        );
    },

    cancelDoctorApplication(id) {
        return withFallback(
            () => axios.delete(`${BASE_URL}/doctor-applications/${id}`, { timeout: ADMIN_TIMEOUT_MS }),
            () => {
                const apps = readJson(DOCTOR_APPLICATIONS_KEY, []).filter((a) => String(a.id) !== String(id));
                writeJson(DOCTOR_APPLICATIONS_KEY, apps);
                return { message: "Invitation cancelled." };
            }
        );
    },

    getDoctorApplicationDocument(id, type) {
        return axios.get(`${BASE_URL}/doctor-applications/${id}/documents/${type}`, {
            responseType: "blob",
            timeout: ADMIN_TIMEOUT_MS,
        });
    },

    getHospitals() {
        return axios
            .get("/api/ml/hospitals", { timeout: ADMIN_TIMEOUT_MS })
            .catch(() => ({ data: fallbackHospitals }));
    },

    createWorker(data) {
        return withFallback(
            () => axios.post(`${BASE_URL}/workers`, data, { timeout: ADMIN_TIMEOUT_MS }),
            () => {
                const registry = readJson(WORKERS_KEY, {});
                const code = String(data.workerCode || `MW${Date.now().toString().slice(-3)}`).toUpperCase();
                const created = { ...data, id: Date.now(), workerCode: code, createdAt: new Date().toISOString() };
                registry[code] = created;
                writeJson(WORKERS_KEY, registry);
                appendLocalAuditLog("Worker Registered", `${created.fullName || code} added`);
                return created;
            }
        );
    },

    updateDoctor(id, data) {
        return withFallback(
            () => axios.put(`${BASE_URL}/doctors/${id}`, data, { timeout: ADMIN_TIMEOUT_MS }),
            () => {
                const doctors = getLocalDoctorsList().map((d) =>
                    String(d.id) === String(id)
                        ? { ...d, ...data, fullName: data.name || data.fullName || d.fullName, phone: data.mobile || data.phone || d.phone }
                        : d
                );
                writeJson(DOCTORS_KEY, doctors);
                return doctors.find((d) => String(d.id) === String(id)) || data;
            }
        );
    },

    deleteDoctor(id, message) {
        return withFallback(
            () => axios.delete(`${BASE_URL}/doctors/${id}`, { data: { message }, timeout: ADMIN_TIMEOUT_MS }),
            () => {
                const doctors = getLocalDoctorsList().filter((d) => String(d.id) !== String(id));
                writeJson(DOCTORS_KEY, doctors);
                appendLocalAuditLog("Doctor Deleted", `Removed doctor #${id}`);
                return { message: "Doctor deleted." };
            }
        );
    },

    getWorkers() {
        return withFallback(
            () => axios.get(`${BASE_URL}/workers`, { timeout: ADMIN_TIMEOUT_MS }),
            () => getLocalWorkersList()
        );
    },

    getProfile() {
        return withFallback(
            () => axios.get(`${BASE_URL}/profile`, { timeout: ADMIN_TIMEOUT_MS }),
            () => ({ ...DEFAULT_ADMIN_PROFILE, ...readJson(ADMIN_PROFILE_KEY, {}) })
        );
    },

    updateProfile(data) {
        return withFallback(
            () => axios.put(`${BASE_URL}/profile`, data, { timeout: ADMIN_TIMEOUT_MS }),
            () => {
                const updated = { ...DEFAULT_ADMIN_PROFILE, ...readJson(ADMIN_PROFILE_KEY, {}), ...data };
                writeJson(ADMIN_PROFILE_KEY, updated);
                return updated;
            }
        );
    },

    getSettings() {
        return withFallback(
            () => axios.get(`${BASE_URL}/settings`, { timeout: ADMIN_TIMEOUT_MS }),
            () => ({ ...DEFAULT_ADMIN_SETTINGS, ...readJson(ADMIN_SETTINGS_KEY, {}) })
        );
    },

    updateSettings(data) {
        return withFallback(
            () => axios.put(`${BASE_URL}/settings`, data, { timeout: ADMIN_TIMEOUT_MS }),
            () => {
                const updated = { ...DEFAULT_ADMIN_SETTINGS, ...readJson(ADMIN_SETTINGS_KEY, {}), ...data };
                writeJson(ADMIN_SETTINGS_KEY, updated);
                return updated;
            }
        );
    },

    logoutAllSessions() {
        return withFallback(
            () => axios.post(`${BASE_URL}/sessions/logout-all`, null, { timeout: ADMIN_TIMEOUT_MS }),
            () => ({ message: "Signed out of other sessions." })
        );
    },

    getAnalytics() {
        return withFallback(
            () => axios.get(`${BASE_URL}/analytics`, { timeout: ADMIN_TIMEOUT_MS }),
            () => buildFallbackAnalytics()
        );
    },

    getAuditLogs() {
        return withFallback(
            () => axios.get(`${BASE_URL}/auditlogs`, { timeout: ADMIN_TIMEOUT_MS }),
            () => getLocalAuditLogs()
        );
    },

    getReports() {
        return withFallback(
            () => axios.get(`${BASE_URL}/reports`, { timeout: ADMIN_TIMEOUT_MS }),
            () => buildFallbackReports()
        );
    },

    downloadReport(id, format = "pdf") {
        return withFallback(
            () =>
                axios.get(`${BASE_URL}/reports/${id}/download`, {
                    params: { format },
                    responseType: "blob",
                    timeout: ADMIN_TIMEOUT_MS,
                }),
            () => {
                const reports = buildFallbackReports();
                const report = reports.find((r) => r.id === id) || reports[0];
                return createSimplePdfBlob(`HealthSync Report - ${report.id}`, [
                    `Title: ${report.title}`,
                    `Type: ${report.type}`,
                    `Date: ${report.date}`,
                    `Status: ${report.status}`,
                    `Details: ${report.details}`,
                ]);
            }
        );
    },
};

export default AdminService;

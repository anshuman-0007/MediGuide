// ============================================================
// MediGuide - Doctor Patient Management System (Frontend JS)
// Uses Vanilla JavaScript + Fetch API to talk to Express backend
// ============================================================

let currentUser = null;
let doctorAppointmentsCache = [];

// ============================================================
// 1. HELPER FUNCTIONS
// ============================================================

// Safely escape text before putting it inside HTML
function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text === undefined || text === null ? "" : String(text);
    return div.innerHTML;
}

// Validate email format
function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Show a feedback message inside a specific alert element
function showMessage(elementId, message, type) {
    const box = document.getElementById(elementId);
    if (!box) return;
    box.textContent = message;
    box.className = `alert ${type}`; // type is "success" or "error"
    box.classList.remove("hidden");
}

// Hide an alert element
function hideMessage(elementId) {
    const box = document.getElementById(elementId);
    if (!box) return;
    box.classList.add("hidden");
    box.textContent = "";
}

// Wrapper for Fetch API calls with JSON and session cookies
async function apiRequest(url, options = {}) {
    const config = {
        credentials: "same-origin",
        headers: {
            "Content-Type": "application/json"
        },
        ...options
    };

    const response = await fetch(url, config);
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Something went wrong. Please try again.");
    }

    return data;
}

// Return status badge HTML for appointment status
function getStatusBadge(status) {
    const lower = (status || "").toLowerCase();
    if (lower === "completed") {
        return `<span class="status-badge status-completed">Completed</span>`;
    }
    if (lower === "cancelled") {
        return `<span class="status-badge status-cancelled">Cancelled</span>`;
    }
    return `<span class="status-badge status-scheduled">${escapeHtml(status || "Scheduled")}</span>`;
}

// ============================================================
// 2. NAVIGATION & VIEW SWITCHING
// ============================================================

function showSection(sectionId) {
    const sections = [
        "homeSection",
        "authSection",
        "patientDashboard",
        "doctorDashboard",
        "adminDashboard"
    ];

    sections.forEach((id) => {
        const el = document.getElementById(id);
        if (el) {
            el.classList.toggle("hidden", id !== sectionId);
        }
    });

    // Update active state on navbar buttons
    document.getElementById("navHome").classList.toggle("active", sectionId === "homeSection");
    document.getElementById("navAbout").classList.remove("active");
    document.getElementById("navLogin").classList.toggle("active", sectionId === "authSection");
    document.getElementById("navDashboard").classList.toggle(
        "active",
        sectionId === "patientDashboard" ||
            sectionId === "doctorDashboard" ||
            sectionId === "adminDashboard"
    );
}

// Update navbar buttons based on login status
function updateNavbar() {
    const navLogin = document.getElementById("navLogin");
    const navDashboard = document.getElementById("navDashboard");
    const navLogout = document.getElementById("navLogout");

    if (currentUser) {
        navLogin.classList.add("hidden");
        navDashboard.classList.remove("hidden");
        navLogout.classList.remove("hidden");
    } else {
        navLogin.classList.remove("hidden");
        navDashboard.classList.add("hidden");
        navLogout.classList.add("hidden");
    }
}

// Open the right dashboard according to user role
async function openRoleDashboard() {
    if (!currentUser) {
        showSection("authSection");
        return;
    }

    if (currentUser.role === "patient") {
        showSection("patientDashboard");
        await loadPatientDashboard();
    } else if (currentUser.role === "doctor") {
        showSection("doctorDashboard");
        await loadDoctorDashboard();
    } else if (currentUser.role === "admin") {
        showSection("adminDashboard");
        await loadAdminDashboard();
    }
}

// Switch between Login tab and Patient Registration tab
function switchAuthTab(mode) {
    const loginTab = document.getElementById("showLoginTab");
    const registerTab = document.getElementById("showRegisterTab");
    const loginContainer = document.getElementById("loginContainer");
    const registerContainer = document.getElementById("registerContainer");

    hideMessage("authMessage");

    if (mode === "register") {
        loginTab.classList.remove("active");
        registerTab.classList.add("active");
        loginContainer.classList.add("hidden");
        registerContainer.classList.remove("hidden");
    } else {
        registerTab.classList.remove("active");
        loginTab.classList.add("active");
        registerContainer.classList.add("hidden");
        loginContainer.classList.remove("hidden");
    }
}

// Select login role (patient, doctor, admin)
function selectLoginRole(role) {
    document.getElementById("loginRole").value = role;

    const roleTitles = {
        patient: "Patient Login",
        doctor: "Doctor Login",
        admin: "Admin Login"
    };

    document.getElementById("loginHeading").textContent = roleTitles[role] || "Login";

    document.querySelectorAll(".role-btn").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.role === role);
    });

    hideMessage("authMessage");
}

// ============================================================
// 3. AUTHENTICATION HANDLERS (LOGIN, REGISTER, LOGOUT)
// ============================================================

async function handleLogin(event) {
    event.preventDefault();
    hideMessage("authMessage");

    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;
    const role = document.getElementById("loginRole").value;

    // Client-side validation
    if (!email || !password) {
        showMessage("authMessage", "Please enter both email and password.", "error");
        return;
    }

    if (!isValidEmail(email)) {
        showMessage("authMessage", "Please enter a valid email address.", "error");
        return;
    }

    try {
        const data = await apiRequest("/api/login", {
            method: "POST",
            body: JSON.stringify({ email, password, role })
        });

        currentUser = data.user;
        document.getElementById("loginForm").reset();
        updateNavbar();
        hideMessage("globalMessage");
        await openRoleDashboard();
    } catch (error) {
        showMessage("authMessage", error.message, "error");
    }
}

async function handleRegister(event) {
    event.preventDefault();
    hideMessage("authMessage");

    const fullName = document.getElementById("regName").value.trim();
    const email = document.getElementById("regEmail").value.trim();
    const ageValue = document.getElementById("regAge").value.trim();
    const age = Number(ageValue);
    const password = document.getElementById("regPassword").value;

    // Client-side validation
    if (!fullName || !email || !ageValue || !password) {
        showMessage("authMessage", "All registration fields are required.", "error");
        return;
    }

    if (fullName.length < 2) {
        showMessage("authMessage", "Full name must be at least 2 characters long.", "error");
        return;
    }

    if (!isValidEmail(email)) {
        showMessage("authMessage", "Please enter a valid email address.", "error");
        return;
    }

    if (!Number.isInteger(age) || age < 1 || age > 120) {
        showMessage("authMessage", "Please enter a valid age between 1 and 120.", "error");
        return;
    }

    if (password.length < 6) {
        showMessage("authMessage", "Password must be at least 6 characters long.", "error");
        return;
    }

    try {
        const data = await apiRequest("/api/register", {
            method: "POST",
            body: JSON.stringify({ fullName, email, age, password })
        });

        document.getElementById("registerForm").reset();
        switchAuthTab("login");
        selectLoginRole("patient");
        document.getElementById("loginEmail").value = email;
        showMessage("authMessage", data.message, "success");
    } catch (error) {
        showMessage("authMessage", error.message, "error");
    }
}

async function handleLogout() {
    try {
        await apiRequest("/api/logout", { method: "POST" });
    } catch (error) {
        // Proceed to clear local UI state even if session already expired
    }

    currentUser = null;
    doctorAppointmentsCache = [];
    updateNavbar();
    showSection("authSection");
    switchAuthTab("login");
    showMessage("authMessage", "You have been logged out successfully.", "success");
}

// ============================================================
// 4. PATIENT DASHBOARD FUNCTIONS
// ============================================================

async function loadPatientDashboard() {
    hideMessage("patientMessage");
    document.getElementById("patientWelcome").textContent = `Welcome, ${currentUser.name}`;

    // Set minimum selectable date to today
    const today = new Date().toISOString().split("T")[0];
    document.getElementById("appointmentDate").min = today;

    await Promise.all([
        loadAvailableDoctorsForPatient(),
        loadPatientAppointments(),
        loadPatientPrescriptions()
    ]);
}

async function loadAvailableDoctorsForPatient() {
    const listContainer = document.getElementById("availableDoctorsList");
    const selectElement = document.getElementById("appointmentDoctorSelect");

    try {
        const data = await apiRequest("/api/doctors");
        const doctors = data.doctors || [];

        // Populate doctor dropdown
        selectElement.innerHTML = `<option value="">-- Choose a Doctor --</option>`;
        doctors.forEach((doc) => {
            const option = document.createElement("option");
            option.value = doc.id;
            option.textContent = `${doc.name} (${doc.specialization})`;
            selectElement.appendChild(option);
        });

        // Populate available doctors list
        if (doctors.length === 0) {
            listContainer.innerHTML = `<p class="muted-text">No doctors are available right now.</p>`;
            return;
        }

        listContainer.innerHTML = doctors
            .map(
                (doc) => `
                <div class="doctor-item">
                    <div>
                        <h4>${escapeHtml(doc.name)}</h4>
                        <p>${escapeHtml(doc.specialization)} &bull; ${escapeHtml(doc.email)}</p>
                    </div>
                    <button type="button" class="btn btn-outline btn-sm select-doctor-btn" data-id="${doc.id}">
                        Select
                    </button>
                </div>
            `
            )
            .join("");

        // Attach click event to each "Select" button
        listContainer.querySelectorAll(".select-doctor-btn").forEach((btn) => {
            btn.addEventListener("click", () => {
                selectElement.value = btn.dataset.id;
                document.getElementById("appointmentDate").focus();
            });
        });
    } catch (error) {
        showMessage("patientMessage", error.message, "error");
    }
}

async function loadPatientAppointments() {
    const tbody = document.getElementById("patientAppointmentsBody");

    try {
        const data = await apiRequest("/api/appointments/patient");
        const appointments = data.appointments || [];

        if (appointments.length === 0) {
            tbody.innerHTML = `<tr><td colspan="4" class="muted-text">You have not booked any appointments yet.</td></tr>`;
            return;
        }

        tbody.innerHTML = appointments
            .map(
                (appt) => `
                <tr>
                    <td>${escapeHtml(appt.doctorName)}</td>
                    <td>${escapeHtml(appt.specialization)}</td>
                    <td>${escapeHtml(appt.date)}</td>
                    <td>${getStatusBadge(appt.status)}</td>
                </tr>
            `
            )
            .join("");
    } catch (error) {
        showMessage("patientMessage", error.message, "error");
    }
}

async function loadPatientPrescriptions() {
    const tbody = document.getElementById("patientPrescriptionsBody");

    try {
        const data = await apiRequest("/api/prescriptions/patient");
        const prescriptions = data.prescriptions || [];

        if (prescriptions.length === 0) {
            tbody.innerHTML = `<tr><td colspan="4" class="muted-text">No prescriptions available yet.</td></tr>`;
            return;
        }

        tbody.innerHTML = prescriptions
            .map(
                (rx) => `
                <tr>
                    <td>${escapeHtml(rx.doctorName)}</td>
                    <td>${escapeHtml(rx.date)}</td>
                    <td><strong>${escapeHtml(rx.medicineName)}</strong></td>
                    <td>${escapeHtml(rx.instructions)}</td>
                </tr>
            `
            )
            .join("");
    } catch (error) {
        showMessage("patientMessage", error.message, "error");
    }
}

async function handleBookAppointment(event) {
    event.preventDefault();
    hideMessage("patientMessage");

    const doctorId = document.getElementById("appointmentDoctorSelect").value;
    const date = document.getElementById("appointmentDate").value;

    if (!doctorId || !date) {
        showMessage("patientMessage", "Please select a doctor and choose an appointment date.", "error");
        return;
    }

    try {
        const data = await apiRequest("/api/appointments", {
            method: "POST",
            body: JSON.stringify({ doctorId: Number(doctorId), date })
        });

        document.getElementById("bookAppointmentForm").reset();
        showMessage("patientMessage", data.message, "success");
        await loadPatientAppointments();
    } catch (error) {
        showMessage("patientMessage", error.message, "error");
    }
}

// ============================================================
// 5. DOCTOR DASHBOARD FUNCTIONS
// ============================================================

async function loadDoctorDashboard() {
    hideMessage("doctorMessage");
    document.getElementById("doctorWelcome").textContent = `Welcome, ${currentUser.name}`;
    document.getElementById("doctorSubtext").textContent =
        `Specialization: ${currentUser.specialization || "Doctor"} | View appointments and save prescriptions.`;

    await Promise.all([loadDoctorAppointments(), loadDoctorPrescriptions()]);
}

function renderSelectedPatientDetails(appointmentId) {
    const box = document.getElementById("selectedPatientDetails");
    const appt = doctorAppointmentsCache.find((item) => item.id === Number(appointmentId));

    if (!appt) {
        box.innerHTML = `
            <p class="muted-text">
                Select an appointment from the table above (or from the dropdown) to view patient details.
            </p>
        `;
        return;
    }

    box.innerHTML = `
        <p><strong>Patient Name:</strong> ${escapeHtml(appt.patientName)}</p>
        <p><strong>Age:</strong> ${escapeHtml(appt.patientAge)} years</p>
        <p><strong>Email:</strong> ${escapeHtml(appt.patientEmail)}</p>
        <p><strong>Appointment Date:</strong> ${escapeHtml(appt.date)}</p>
        <p><strong>Status:</strong> ${getStatusBadge(appt.status)}</p>
    `;
}

async function loadDoctorAppointments() {
    const tbody = document.getElementById("doctorAppointmentsBody");
    const selectElement = document.getElementById("rxAppointmentSelect");

    try {
        const data = await apiRequest("/api/appointments/doctor");
        doctorAppointmentsCache = data.appointments || [];

        // Populate prescription appointment dropdown
        selectElement.innerHTML = `<option value="">-- Choose an Appointment --</option>`;
        doctorAppointmentsCache.forEach((appt) => {
            if (appt.status !== "Cancelled") {
                const option = document.createElement("option");
                option.value = appt.id;
                option.textContent = `${appt.patientName} - ${appt.date} (${appt.status})`;
                selectElement.appendChild(option);
            }
        });

        if (doctorAppointmentsCache.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" class="muted-text">No appointments assigned to you yet.</td></tr>`;
            renderSelectedPatientDetails(null);
            return;
        }

        tbody.innerHTML = doctorAppointmentsCache
            .map(
                (appt) => `
                <tr>
                    <td>${escapeHtml(appt.patientName)}</td>
                    <td>${escapeHtml(appt.patientAge)}</td>
                    <td>${escapeHtml(appt.patientEmail)}</td>
                    <td>${escapeHtml(appt.date)}</td>
                    <td>${getStatusBadge(appt.status)}</td>
                    <td>
                        <button
                            type="button"
                            class="btn btn-outline btn-sm prescribe-btn"
                            data-id="${appt.id}"
                            ${appt.status === "Cancelled" ? "disabled" : ""}
                        >
                            Prescribe
                        </button>
                    </td>
                </tr>
            `
            )
            .join("");

        // Clicking "Prescribe" fills patient details and selects the appointment
        tbody.querySelectorAll(".prescribe-btn").forEach((btn) => {
            btn.addEventListener("click", () => {
                const apptId = btn.dataset.id;
                selectElement.value = apptId;
                renderSelectedPatientDetails(apptId);
                document.getElementById("rxMedicineName").focus();
            });
        });

        renderSelectedPatientDetails(selectElement.value);
    } catch (error) {
        showMessage("doctorMessage", error.message, "error");
    }
}

async function loadDoctorPrescriptions() {
    const tbody = document.getElementById("doctorPrescriptionsBody");

    try {
        const data = await apiRequest("/api/prescriptions/doctor");
        const prescriptions = data.prescriptions || [];

        if (prescriptions.length === 0) {
            tbody.innerHTML = `<tr><td colspan="4" class="muted-text">No prescriptions saved yet.</td></tr>`;
            return;
        }

        tbody.innerHTML = prescriptions
            .map(
                (rx) => `
                <tr>
                    <td>${escapeHtml(rx.patientName)}</td>
                    <td>${escapeHtml(rx.date)}</td>
                    <td><strong>${escapeHtml(rx.medicineName)}</strong></td>
                    <td>${escapeHtml(rx.instructions)}</td>
                </tr>
            `
            )
            .join("");
    } catch (error) {
        showMessage("doctorMessage", error.message, "error");
    }
}

async function handleSavePrescription(event) {
    event.preventDefault();
    hideMessage("doctorMessage");

    const appointmentId = document.getElementById("rxAppointmentSelect").value;
    const medicineName = document.getElementById("rxMedicineName").value.trim();
    const instructions = document.getElementById("rxInstructions").value.trim();

    if (!appointmentId || !medicineName || !instructions) {
        showMessage(
            "doctorMessage",
            "Please select an appointment and enter medicine name and instructions.",
            "error"
        );
        return;
    }

    try {
        const data = await apiRequest("/api/prescriptions", {
            method: "POST",
            body: JSON.stringify({
                appointmentId: Number(appointmentId),
                medicineName,
                instructions
            })
        });

        document.getElementById("prescriptionForm").reset();
        showMessage("doctorMessage", data.message, "success");
        await Promise.all([loadDoctorAppointments(), loadDoctorPrescriptions()]);
    } catch (error) {
        showMessage("doctorMessage", error.message, "error");
    }
}

// ============================================================
// 6. ADMIN DASHBOARD FUNCTIONS
// ============================================================

async function loadAdminDashboard() {
    hideMessage("adminMessage");
    document.getElementById("adminWelcome").textContent = `Welcome, ${currentUser.name}`;

    await Promise.all([loadAdminStats(), loadAdminDoctors()]);
}

async function loadAdminStats() {
    try {
        const data = await apiRequest("/api/admin/stats");
        document.getElementById("statTotalDoctors").textContent = data.stats.totalDoctors;
        document.getElementById("statTotalPatients").textContent = data.stats.totalPatients;
        document.getElementById("statTotalAppointments").textContent = data.stats.totalAppointments;
    } catch (error) {
        showMessage("adminMessage", error.message, "error");
    }
}

async function loadAdminDoctors() {
    const tbody = document.getElementById("adminDoctorsBody");

    try {
        const data = await apiRequest("/api/doctors");
        const doctors = data.doctors || [];

        if (doctors.length === 0) {
            tbody.innerHTML = `<tr><td colspan="4" class="muted-text">No doctors found.</td></tr>`;
            return;
        }

        tbody.innerHTML = doctors
            .map(
                (doc) => `
                <tr>
                    <td>${escapeHtml(doc.name)}</td>
                    <td>${escapeHtml(doc.email)}</td>
                    <td>${escapeHtml(doc.specialization)}</td>
                    <td>
                        <button type="button" class="btn btn-danger btn-sm remove-doctor-btn" data-id="${doc.id}" data-name="${escapeHtml(doc.name)}">
                            Remove
                        </button>
                    </td>
                </tr>
            `
            )
            .join("");

        tbody.querySelectorAll(".remove-doctor-btn").forEach((btn) => {
            btn.addEventListener("click", async () => {
                await handleRemoveDoctor(btn.dataset.id, btn.dataset.name);
            });
        });
    } catch (error) {
        showMessage("adminMessage", error.message, "error");
    }
}

async function handleAddDoctor(event) {
    event.preventDefault();
    hideMessage("adminMessage");

    const name = document.getElementById("docName").value.trim();
    const email = document.getElementById("docEmail").value.trim();
    const specialization = document.getElementById("docSpecialization").value.trim();
    const password = document.getElementById("docPassword").value;

    if (!name || !email || !specialization || !password) {
        showMessage(
            "adminMessage",
            "Please enter doctor name, email, specialization, and password.",
            "error"
        );
        return;
    }

    if (!isValidEmail(email)) {
        showMessage("adminMessage", "Please enter a valid email address.", "error");
        return;
    }

    if (password.length < 6) {
        showMessage("adminMessage", "Doctor password must be at least 6 characters long.", "error");
        return;
    }

    try {
        const data = await apiRequest("/api/doctors", {
            method: "POST",
            body: JSON.stringify({ name, email, specialization, password })
        });

        document.getElementById("addDoctorForm").reset();
        showMessage("adminMessage", data.message, "success");
        await Promise.all([loadAdminStats(), loadAdminDoctors()]);
    } catch (error) {
        showMessage("adminMessage", error.message, "error");
    }
}

async function handleRemoveDoctor(doctorId, doctorName) {
    hideMessage("adminMessage");

    const confirmed = window.confirm(`Are you sure you want to remove ${doctorName}?`);
    if (!confirmed) return;

    try {
        const data = await apiRequest(`/api/doctors/${doctorId}`, {
            method: "DELETE"
        });

        showMessage("adminMessage", data.message, "success");
        await Promise.all([loadAdminStats(), loadAdminDoctors()]);
    } catch (error) {
        showMessage("adminMessage", error.message, "error");
    }
}

// ============================================================
// 7. INITIALIZATION & EVENT LISTENERS
// ============================================================

document.addEventListener("DOMContentLoaded", async () => {
    // Navbar & Home page buttons
    document.getElementById("logoLink").addEventListener("click", (e) => {
        e.preventDefault();
        showSection("homeSection");
    });

    document.getElementById("navHome").addEventListener("click", () => {
        showSection("homeSection");
        window.scrollTo({ top: 0, behavior: "smooth" });
    });

    document.getElementById("navAbout").addEventListener("click", () => {
        showSection("homeSection");
        document.getElementById("navHome").classList.remove("active");
        document.getElementById("navAbout").classList.add("active");
        document.getElementById("aboutSection").scrollIntoView({ behavior: "smooth" });
    });

    document.getElementById("learnMoreBtn").addEventListener("click", () => {
        document.getElementById("aboutSection").scrollIntoView({ behavior: "smooth" });
    });

    document.getElementById("navLogin").addEventListener("click", () => {
        showSection("authSection");
        switchAuthTab("login");
    });

    document.getElementById("getStartedBtn").addEventListener("click", () => {
        if (currentUser) {
            openRoleDashboard();
        } else {
            showSection("authSection");
            switchAuthTab("login");
        }
    });

    document.getElementById("navDashboard").addEventListener("click", () => {
        openRoleDashboard();
    });

    // Logout buttons
    document.getElementById("navLogout").addEventListener("click", handleLogout);
    document.getElementById("patientLogoutBtn").addEventListener("click", handleLogout);
    document.getElementById("doctorLogoutBtn").addEventListener("click", handleLogout);
    document.getElementById("adminLogoutBtn").addEventListener("click", handleLogout);

    // Auth tab & role buttons
    document.getElementById("showLoginTab").addEventListener("click", () => switchAuthTab("login"));
    document.getElementById("showRegisterTab").addEventListener("click", () => switchAuthTab("register"));

    document.querySelectorAll(".role-btn").forEach((btn) => {
        btn.addEventListener("click", () => selectLoginRole(btn.dataset.role));
    });

    // Forms
    document.getElementById("loginForm").addEventListener("submit", handleLogin);
    document.getElementById("registerForm").addEventListener("submit", handleRegister);
    document.getElementById("bookAppointmentForm").addEventListener("submit", handleBookAppointment);
    document.getElementById("prescriptionForm").addEventListener("submit", handleSavePrescription);
    document.getElementById("addDoctorForm").addEventListener("submit", handleAddDoctor);

    // Doctor appointment select change updates patient details card
    document.getElementById("rxAppointmentSelect").addEventListener("change", (e) => {
        renderSelectedPatientDetails(e.target.value);
    });

    // Check existing session on page load
    try {
        const data = await apiRequest("/api/me");
        if (data.user) {
            currentUser = data.user;
            updateNavbar();
            await openRoleDashboard();
        } else {
            updateNavbar();
            showSection("homeSection");
        }
    } catch (error) {
        updateNavbar();
        showSection("homeSection");
    }
});

// MediGuide - Doctor Patient Management System (Backend Server)
// Built with Node.js, Express.js, express-session, and MySQL (mysql2)

const express = require("express");
const session = require("express-session");
const path = require("path");
require("dotenv").config();

// Import MySQL connection pool from db.js
const db = require("./db");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// ============================================================
// 1. MIDDLEWARE CONFIGURATION
// ============================================================

// Trust Render's reverse proxy so cookies work smoothly in production
app.set("trust proxy", 1);

// Parse incoming JSON request bodies
app.use(express.json());

// Configure express-session for login session management
app.use(
    session({
        secret: process.env.SESSION_SECRET || "mediguide-secret-key-2026", // Used to sign the session ID cookie
        resave: false,
        saveUninitialized: false,
        cookie: {
            httpOnly: true, // Prevents client-side JS from reading the cookie
            sameSite: "lax",
            maxAge: 1000 * 60 * 60 * 2 // Session valid for 2 hours
        }
    })
);

// Serve static frontend files from the Frontend folder
app.use(express.static(path.join(__dirname, "..", "Frontend")));

// ============================================================
// 2. HELPER FUNCTIONS & VALIDATION
// ============================================================

// Check if an email address has a valid format
function isValidEmail(email) {
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailPattern.test(email);
}

// Remove password field before sending user data to frontend
function sanitizeUser(user, role) {
    const safeUser = {
        id: user.id,
        name: user.name,
        email: user.email,
        role: role || user.role
    };

    if (user.age !== undefined) {
        safeUser.age = user.age;
    }
    if (user.specialization !== undefined) {
        safeUser.specialization = user.specialization;
    }

    return safeUser;
}

// ============================================================
// 3. AUTHENTICATION & ROLE AUTHORIZATION MIDDLEWARE
// ============================================================

// Ensure logged-in user has one of the allowed roles
function requireRole(...allowedRoles) {
    return function (req, res, next) {
        if (!req.session || !req.session.user) {
            return res.status(401).json({
                success: false,
                message: "Please log in first."
            });
        }

        if (!allowedRoles.includes(req.session.user.role)) {
            return res.status(403).json({
                success: false,
                message: "Access denied. You do not have permission for this action."
            });
        }

        next();
    };
}

// ============================================================
// 4. AUTHENTICATION ROUTES
// ============================================================

// Check current logged-in session
app.get("/api/me", (req, res) => {
    if (req.session && req.session.user) {
        return res.json({
            success: true,
            user: req.session.user
        });
    }
    return res.json({
        success: true,
        user: null
    });
});

// Patient Registration
app.post("/api/register", async (req, res) => {
    const fullName = (req.body.fullName || "").trim();
    const email = (req.body.email || "").trim().toLowerCase();
    const age = Number(req.body.age);
    const password = req.body.password || "";

    // Input validation
    if (!fullName || !email || !req.body.age || !password) {
        return res.status(400).json({
            success: false,
            message: "All registration fields are required."
        });
    }

    if (fullName.length < 2) {
        return res.status(400).json({
            success: false,
            message: "Full name must be at least 2 characters long."
        });
    }

    if (!isValidEmail(email)) {
        return res.status(400).json({
            success: false,
            message: "Please enter a valid email address."
        });
    }

    if (!Number.isInteger(age) || age < 1 || age > 120) {
        return res.status(400).json({
            success: false,
            message: "Please enter a valid age between 1 and 120."
        });
    }

    if (password.length < 6) {
        return res.status(400).json({
            success: false,
            message: "Password must be at least 6 characters long."
        });
    }

    try {
        // Check if email is already registered in MySQL
        const [existingRows] = await db.query(
            "SELECT id FROM patients WHERE email = ?",
            [email]
        );

        if (existingRows.length > 0) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists. Please log in."
            });
        }

        // Insert new patient into MySQL
        const [result] = await db.query(
            "INSERT INTO patients (name, email, age, password) VALUES (?, ?, ?, ?)",
            [fullName, email, age, password]
        );

        const safePatient = sanitizeUser(
            { id: result.insertId, name: fullName, email, age },
            "patient"
        );

        return res.status(201).json({
            success: true,
            message: "Registration successful! You can now log in as a patient.",
            patient: safePatient
        });
    } catch (error) {
        console.error("Registration error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Database error during registration. Please try again."
        });
    }
});

// Role-Based User Login (Patient, Doctor, or Admin)
app.post("/api/login", async (req, res) => {
    const email = (req.body.email || "").trim().toLowerCase();
    const password = req.body.password || "";
    const role = (req.body.role || "").trim().toLowerCase();

    if (!email || !password || !role) {
        return res.status(400).json({
            success: false,
            message: "Please enter your email, password, and select a role."
        });
    }

    if (!isValidEmail(email)) {
        return res.status(400).json({
            success: false,
            message: "Please enter a valid email address."
        });
    }

    // Map selected role to the corresponding MySQL table
    let tableName = "";
    if (role === "patient") {
        tableName = "patients";
    } else if (role === "doctor") {
        tableName = "doctors";
    } else if (role === "admin") {
        tableName = "admins";
    } else {
        return res.status(400).json({
            success: false,
            message: "Invalid login role selected."
        });
    }

    try {
        const [rows] = await db.query(
            `SELECT * FROM ${tableName} WHERE email = ? LIMIT 1`,
            [email]
        );

        if (rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: `No ${role} account found with this email address.`
            });
        }

        const foundUser = rows[0];

        if (foundUser.password !== password) {
            return res.status(401).json({
                success: false,
                message: "Incorrect password. Please try again."
            });
        }

        const safeUser = sanitizeUser(foundUser, role);
        req.session.user = safeUser;

        return res.json({
            success: true,
            message: `Welcome back, ${safeUser.name}!`,
            user: safeUser
        });
    } catch (error) {
        console.error("Login error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Database error during login. Check MySQL connection."
        });
    }
});

// User Logout
app.post("/api/logout", (req, res) => {
    if (!req.session) {
        return res.json({ success: true, message: "Logged out successfully." });
    }

    req.session.destroy((err) => {
        if (err) {
            return res.status(500).json({
                success: false,
                message: "Could not log out. Please try again."
            });
        }
        res.clearCookie("connect.sid");
        return res.json({
            success: true,
            message: "You have been logged out successfully."
        });
    });
});

// ============================================================
// 5. DOCTOR MANAGEMENT ROUTES (Patient & Admin)
// ============================================================

// Display available doctors (accessible to Patients and Admins)
app.get("/api/doctors", requireRole("patient", "admin"), async (req, res) => {
    try {
        const [rows] = await db.query(
            "SELECT id, name, email, specialization FROM doctors ORDER BY id ASC"
        );
        const doctors = rows.map((doc) => sanitizeUser(doc, "doctor"));

        return res.json({
            success: true,
            doctors
        });
    } catch (error) {
        console.error("Fetch doctors error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Could not load doctors from database."
        });
    }
});

// Add a new doctor (Admin only)
app.post("/api/doctors", requireRole("admin"), async (req, res) => {
    const name = (req.body.name || "").trim();
    const email = (req.body.email || "").trim().toLowerCase();
    const specialization = (req.body.specialization || "").trim();
    const password = req.body.password || "";

    if (!name || !email || !specialization || !password) {
        return res.status(400).json({
            success: false,
            message: "Please fill in doctor name, email, specialization, and password."
        });
    }

    if (name.length < 2) {
        return res.status(400).json({
            success: false,
            message: "Doctor name must be at least 2 characters long."
        });
    }

    if (!isValidEmail(email)) {
        return res.status(400).json({
            success: false,
            message: "Please enter a valid email address for the doctor."
        });
    }

    if (password.length < 6) {
        return res.status(400).json({
            success: false,
            message: "Doctor password must be at least 6 characters long."
        });
    }

    try {
        const [existingRows] = await db.query(
            "SELECT id FROM doctors WHERE email = ?",
            [email]
        );

        if (existingRows.length > 0) {
            return res.status(409).json({
                success: false,
                message: "A doctor with this email already exists."
            });
        }

        const [result] = await db.query(
            "INSERT INTO doctors (name, email, specialization, password) VALUES (?, ?, ?, ?)",
            [name, email, specialization, password]
        );

        const safeDoctor = sanitizeUser(
            { id: result.insertId, name, email, specialization },
            "doctor"
        );

        return res.status(201).json({
            success: true,
            message: `${name} (${specialization}) added successfully.`,
            doctor: safeDoctor
        });
    } catch (error) {
        console.error("Add doctor error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Database error while adding doctor."
        });
    }
});

// Remove a doctor by ID (Admin only)
app.delete("/api/doctors/:id", requireRole("admin"), async (req, res) => {
    const doctorId = Number(req.params.id);

    try {
        const [doctorRows] = await db.query(
            "SELECT id, name FROM doctors WHERE id = ?",
            [doctorId]
        );

        if (doctorRows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Doctor not found."
            });
        }

        const doctorName = doctorRows[0].name;

        // Mark scheduled appointments for removed doctor as Cancelled
        await db.query(
            "UPDATE appointments SET status = 'Cancelled' WHERE doctor_id = ? AND status = 'Scheduled'",
            [doctorId]
        );

        // Delete doctor (appointments & prescriptions retain doctor_name safely via ON DELETE SET NULL)
        await db.query("DELETE FROM doctors WHERE id = ?", [doctorId]);

        return res.json({
            success: true,
            message: `${doctorName} has been removed from MediGuide.`
        });
    } catch (error) {
        console.error("Delete doctor error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Database error while removing doctor."
        });
    }
});

// ============================================================
// 6. APPOINTMENT ROUTES (Patient & Doctor)
// ============================================================

// Book an appointment (Patient only)
app.post("/api/appointments", requireRole("patient"), async (req, res) => {
    const doctorId = Number(req.body.doctorId);
    const date = (req.body.date || "").trim();
    const patient = req.session.user;

    if (!doctorId || !date) {
        return res.status(400).json({
            success: false,
            message: "Please select a doctor and an appointment date."
        });
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return res.status(400).json({
            success: false,
            message: "Please choose a valid appointment date."
        });
    }

    const currentToday = new Date().toISOString().split("T")[0];
    if (date < currentToday) {
        return res.status(400).json({
            success: false,
            message: "Appointment date cannot be in the past."
        });
    }

    try {
        const [doctorRows] = await db.query(
            "SELECT id, name, specialization FROM doctors WHERE id = ?",
            [doctorId]
        );

        if (doctorRows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Selected doctor is not available."
            });
        }

        const doctor = doctorRows[0];

        // Prevent duplicate booking for the same patient, doctor, and date
        const [duplicateRows] = await db.query(
            `SELECT id FROM appointments
             WHERE patient_id = ? AND doctor_id = ? AND appointment_date = ? AND status != 'Cancelled'`,
            [patient.id, doctor.id, date]
        );

        if (duplicateRows.length > 0) {
            return res.status(409).json({
                success: false,
                message: `You already have an appointment with ${doctor.name} on ${date}.`
            });
        }

        const [result] = await db.query(
            `INSERT INTO appointments
             (patient_id, doctor_id, patient_name, patient_email, patient_age, doctor_name, specialization, appointment_date, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Scheduled')`,
            [
                patient.id,
                doctor.id,
                patient.name,
                patient.email,
                patient.age,
                doctor.name,
                doctor.specialization,
                date
            ]
        );

        return res.status(201).json({
            success: true,
            message: `Appointment booked with ${doctor.name} for ${date}.`,
            appointment: {
                id: result.insertId,
                patientId: patient.id,
                patientName: patient.name,
                patientEmail: patient.email,
                patientAge: patient.age,
                doctorId: doctor.id,
                doctorName: doctor.name,
                specialization: doctor.specialization,
                date,
                status: "Scheduled"
            }
        });
    } catch (error) {
        console.error("Book appointment error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Database error while booking appointment."
        });
    }
});

// Display patient appointments (Patient only)
app.get("/api/appointments/patient", requireRole("patient"), async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT
                id,
                patient_id AS patientId,
                patient_name AS patientName,
                patient_email AS patientEmail,
                patient_age AS patientAge,
                doctor_id AS doctorId,
                doctor_name AS doctorName,
                specialization,
                appointment_date AS date,
                status
             FROM appointments
             WHERE patient_id = ?
             ORDER BY appointment_date DESC, id DESC`,
            [req.session.user.id]
        );

        return res.json({
            success: true,
            appointments: rows
        });
    } catch (error) {
        console.error("Patient appointments error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Could not load your appointments."
        });
    }
});

// Display doctor appointments (Doctor only)
app.get("/api/appointments/doctor", requireRole("doctor"), async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT
                id,
                patient_id AS patientId,
                patient_name AS patientName,
                patient_email AS patientEmail,
                patient_age AS patientAge,
                doctor_id AS doctorId,
                doctor_name AS doctorName,
                specialization,
                appointment_date AS date,
                status
             FROM appointments
             WHERE doctor_id = ?
             ORDER BY appointment_date ASC, id DESC`,
            [req.session.user.id]
        );

        return res.json({
            success: true,
            appointments: rows
        });
    } catch (error) {
        console.error("Doctor appointments error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Could not load doctor appointments."
        });
    }
});

// ============================================================
// 7. PRESCRIPTION ROUTES (Doctor & Patient)
// ============================================================

// Add a prescription for a patient's appointment (Doctor only)
app.post("/api/prescriptions", requireRole("doctor"), async (req, res) => {
    const appointmentId = Number(req.body.appointmentId);
    const medicineName = (req.body.medicineName || "").trim();
    const instructions = (req.body.instructions || "").trim();
    const doctor = req.session.user;

    if (!appointmentId || !medicineName || !instructions) {
        return res.status(400).json({
            success: false,
            message: "Please select an appointment and enter medicine name and instructions."
        });
    }

    try {
        const [apptRows] = await db.query(
            `SELECT
                id,
                patient_id AS patientId,
                patient_name AS patientName,
                appointment_date AS date,
                status
             FROM appointments
             WHERE id = ? AND doctor_id = ?`,
            [appointmentId, doctor.id]
        );

        if (apptRows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Appointment not found or not assigned to you."
            });
        }

        const appointment = apptRows[0];

        if (appointment.status === "Cancelled") {
            return res.status(400).json({
                success: false,
                message: "Cannot write a prescription for a cancelled appointment."
            });
        }

        const [result] = await db.query(
            `INSERT INTO prescriptions
             (appointment_id, patient_id, doctor_id, patient_name, doctor_name, specialization, medicine_name, instructions, prescription_date)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                appointment.id,
                appointment.patientId,
                doctor.id,
                appointment.patientName,
                doctor.name,
                doctor.specialization,
                medicineName,
                instructions,
                appointment.date
            ]
        );

        // Mark appointment as Completed once prescription is saved
        await db.query(
            "UPDATE appointments SET status = 'Completed' WHERE id = ?",
            [appointment.id]
        );

        return res.status(201).json({
            success: true,
            message: `Prescription saved for ${appointment.patientName}.`,
            prescription: {
                id: result.insertId,
                appointmentId: appointment.id,
                patientId: appointment.patientId,
                patientName: appointment.patientName,
                doctorId: doctor.id,
                doctorName: doctor.name,
                specialization: doctor.specialization,
                medicineName,
                instructions,
                date: appointment.date
            }
        });
    } catch (error) {
        console.error("Save prescription error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Database error while saving prescription."
        });
    }
});

// Display patient prescriptions (Patient only)
app.get("/api/prescriptions/patient", requireRole("patient"), async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT
                id,
                appointment_id AS appointmentId,
                patient_id AS patientId,
                patient_name AS patientName,
                doctor_id AS doctorId,
                doctor_name AS doctorName,
                specialization,
                medicine_name AS medicineName,
                instructions,
                prescription_date AS date
             FROM prescriptions
             WHERE patient_id = ?
             ORDER BY id DESC`,
            [req.session.user.id]
        );

        return res.json({
            success: true,
            prescriptions: rows
        });
    } catch (error) {
        console.error("Patient prescriptions error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Could not load your prescriptions."
        });
    }
});

// Display prescriptions issued by the logged-in doctor (Doctor only)
app.get("/api/prescriptions/doctor", requireRole("doctor"), async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT
                id,
                appointment_id AS appointmentId,
                patient_id AS patientId,
                patient_name AS patientName,
                doctor_id AS doctorId,
                doctor_name AS doctorName,
                specialization,
                medicine_name AS medicineName,
                instructions,
                prescription_date AS date
             FROM prescriptions
             WHERE doctor_id = ?
             ORDER BY id DESC`,
            [req.session.user.id]
        );

        return res.json({
            success: true,
            prescriptions: rows
        });
    } catch (error) {
        console.error("Doctor prescriptions error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Could not load saved prescriptions."
        });
    }
});

// ============================================================
// 8. ADMIN DASHBOARD STATS ROUTE
// ============================================================

// Display system totals for Admin Dashboard (Admin only)
app.get("/api/admin/stats", requireRole("admin"), async (req, res) => {
    try {
        const [[doctorCount]] = await db.query("SELECT COUNT(*) AS total FROM doctors");
        const [[patientCount]] = await db.query("SELECT COUNT(*) AS total FROM patients");
        const [[appointmentCount]] = await db.query("SELECT COUNT(*) AS total FROM appointments");

        return res.json({
            success: true,
            stats: {
                totalDoctors: doctorCount.total,
                totalPatients: patientCount.total,
                totalAppointments: appointmentCount.total
            }
        });
    } catch (error) {
        console.error("Admin stats error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Could not load admin dashboard statistics."
        });
    }
});

// ============================================================
// 9. FALLBACK & SERVER START
// ============================================================

// Health check route (shows database connection status without exposing secrets)
app.get("/health", async (req, res) => {
    try {
        await db.query("SELECT 1");
        return res.json({ status: "ok", db: "connected" });
    } catch (error) {
        return res.json({ status: "ok", db: "error", message: error.message });
    }
});

// Serve index.html for root path
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "..", "Frontend", "index.html"));
});

// Create tables & seed initial accounts automatically when AUTO_INIT_DB=true (helpful on Render)
async function initializeDatabaseIfEnabled() {
    if (process.env.AUTO_INIT_DB !== "true") {
        return;
    }

    await db.query(`
        CREATE TABLE IF NOT EXISTS patients (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(100) NOT NULL,
            email VARCHAR(120) NOT NULL UNIQUE,
            age INT NOT NULL,
            password VARCHAR(255) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await db.query(`
        CREATE TABLE IF NOT EXISTS doctors (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(100) NOT NULL,
            email VARCHAR(120) NOT NULL UNIQUE,
            specialization VARCHAR(100) NOT NULL,
            password VARCHAR(255) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await db.query(`
        CREATE TABLE IF NOT EXISTS admins (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(100) NOT NULL,
            email VARCHAR(120) NOT NULL UNIQUE,
            password VARCHAR(255) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await db.query(`
        CREATE TABLE IF NOT EXISTS appointments (
            id INT AUTO_INCREMENT PRIMARY KEY,
            patient_id INT NOT NULL,
            doctor_id INT NULL,
            patient_name VARCHAR(100) NOT NULL,
            patient_email VARCHAR(120) NOT NULL,
            patient_age INT NOT NULL,
            doctor_name VARCHAR(100) NOT NULL,
            specialization VARCHAR(100) NOT NULL,
            appointment_date DATE NOT NULL,
            status ENUM('Scheduled', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Scheduled',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
            FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE SET NULL
        )
    `);

    await db.query(`
        CREATE TABLE IF NOT EXISTS prescriptions (
            id INT AUTO_INCREMENT PRIMARY KEY,
            appointment_id INT NOT NULL,
            patient_id INT NOT NULL,
            doctor_id INT NULL,
            patient_name VARCHAR(100) NOT NULL,
            doctor_name VARCHAR(100) NOT NULL,
            specialization VARCHAR(100) NOT NULL,
            medicine_name VARCHAR(150) NOT NULL,
            instructions TEXT NOT NULL,
            prescription_date DATE NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE,
            FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
            FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE SET NULL
        )
    `);

    await db.query(
        `INSERT IGNORE INTO patients (id, name, email, age, password)
         VALUES (1, 'Aarav Patel', 'aarav@mediguide.com', 24, 'patient123')`
    );

    await db.query(
        `INSERT IGNORE INTO doctors (id, name, email, specialization, password) VALUES
         (1, 'Dr. Ananya Sharma', 'ananya@mediguide.com', 'Cardiologist', 'doctor123'),
         (2, 'Dr. Rajesh Verma', 'rajesh@mediguide.com', 'Dermatologist', 'doctor123'),
         (3, 'Dr. Priya Nair', 'priya@mediguide.com', 'General Physician', 'doctor123')`
    );

    await db.query(
        `INSERT IGNORE INTO admins (id, name, email, password)
         VALUES (1, 'System Admin', 'admin@mediguide.com', 'admin123')`
    );

    console.log("Database tables and seed accounts verified (AUTO_INIT_DB=true).");
}

app.listen(PORT, async () => {
    console.log(`MediGuide server is running at http://localhost:${PORT}`);
    try {
        await db.query("SELECT 1");
        console.log("Connected to MySQL database successfully.");
        await initializeDatabaseIfEnabled();
    } catch (error) {
        console.warn("MySQL connection warning:", error.message);
        console.warn("Please check Backend/.env credentials and run Backend/schema.sql in MySQL Workbench.");
    }
});

-- ============================================================
-- MediGuide - Doctor Patient Management System
-- MySQL Database Schema & Demo Seed Data
-- Run this script in MySQL Workbench before starting server.js
-- ============================================================

CREATE DATABASE IF NOT EXISTS mediguide;
USE mediguide;

-- 1. Patients Table
CREATE TABLE IF NOT EXISTS patients (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(120) NOT NULL UNIQUE,
    age INT NOT NULL,
    password VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Doctors Table
CREATE TABLE IF NOT EXISTS doctors (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(120) NOT NULL UNIQUE,
    specialization VARCHAR(100) NOT NULL,
    password VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Admins Table
CREATE TABLE IF NOT EXISTS admins (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(120) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. Appointments Table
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
);

-- 5. Prescriptions Table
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
);

-- ============================================================
-- Demo Seed Data (Safe to re-run with INSERT IGNORE)
-- ============================================================

-- Demo Patient
INSERT IGNORE INTO patients (id, name, email, age, password) VALUES
(1, 'Aarav Patel', 'aarav@mediguide.com', 24, 'patient123');

-- Demo Doctors
INSERT IGNORE INTO doctors (id, name, email, specialization, password) VALUES
(1, 'Dr. Ananya Sharma', 'ananya@mediguide.com', 'Cardiologist', 'doctor123'),
(2, 'Dr. Rajesh Verma', 'rajesh@mediguide.com', 'Dermatologist', 'doctor123'),
(3, 'Dr. Priya Nair', 'priya@mediguide.com', 'General Physician', 'doctor123');

-- Demo Admin
INSERT IGNORE INTO admins (id, name, email, password) VALUES
(1, 'System Admin', 'admin@mediguide.com', 'admin123');

-- Sample Appointment for today
INSERT IGNORE INTO appointments (
    id, patient_id, doctor_id, patient_name, patient_email, patient_age,
    doctor_name, specialization, appointment_date, status
) VALUES (
    1, 1, 1, 'Aarav Patel', 'aarav@mediguide.com', 24,
    'Dr. Ananya Sharma', 'Cardiologist', CURDATE(), 'Scheduled'
);

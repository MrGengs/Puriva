// Firebase initialization untuk semua halaman
// File ini harus di-load di semua halaman yang membutuhkan Firebase

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";
import { firebaseConfig } from "./config-firebase.js";

// Initialize Firebase hanya sekali
let app, auth, db, rtdb;

if (!window.firebaseApp) {
    try {
        app = initializeApp(firebaseConfig);
        auth = getAuth(app);
        db = getFirestore(app);
        rtdb = getDatabase(app);
        
        // Export ke window untuk digunakan di halaman lain
        window.firebaseApp = app;
        window.firebaseAuth = auth;
        window.firebaseDb = db;
        window.firebaseRtdb = rtdb;
        
        console.log('✅ [Firebase Init] Firebase initialized successfully (Auth, Firestore, Realtime DB)');
    } catch (error) {
        console.error('❌ [Firebase Init] Failed to initialize Firebase:', error);
    }
} else {
    // Firebase sudah diinisialisasi, gunakan yang sudah ada
    app = window.firebaseApp;
    auth = window.firebaseAuth;
    db = window.firebaseDb;
    rtdb = window.firebaseRtdb || getDatabase(app);
    if (!window.firebaseRtdb) {
        window.firebaseRtdb = rtdb;
    }
    console.log('✅ [Firebase Init] Using existing Firebase instance');
}

// Export untuk digunakan di module lain
export { app, auth, db, rtdb };


// Authentication check for all pages
// This file must be loaded on all pages except index.html and auth.html
// Uses Firebase Auth as primary check (does not use localStorage)

// Import Firebase initialization
import { auth } from './firebase-init.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

let authCheckExecuted = false;
let redirecting = false;

function checkAuthStatus() {
    const currentPage = window.location.pathname.split('/').pop();
    
    // Skip check for index.html and auth.html
    if (currentPage === 'index.html' || currentPage === 'auth.html' || currentPage === '' || currentPage === 'index.html') {
        return;
    }
    
    // Prevent multiple executions
    if (authCheckExecuted || redirecting) {
        return;
    }
    
    // Wait for Firebase Auth ready with retry
    const checkAuth = () => {
        const authInstance = window.firebaseAuth || auth;
        
        if (!authInstance) {
            console.warn('⚠️ [Auth Check] Firebase Auth not initialized yet, waiting...');
            // Wait a bit and try again (max 5 seconds)
            let retryCount = 0;
            const maxRetries = 10;
            const retryInterval = setInterval(() => {
                retryCount++;
                const retryAuth = window.firebaseAuth || auth;
                if (retryAuth) {
                    clearInterval(retryInterval);
                    checkAuthStatusWithAuth(retryAuth);
                } else if (retryCount >= maxRetries) {
                    clearInterval(retryInterval);
                    console.error('❌ [Auth Check] Firebase Auth still not available after wait');
                    if (!redirecting) {
                        redirecting = true;
                        window.location.href = 'auth.html';
                    }
                }
            }, 500);
            return;
        }
        
        authCheckExecuted = true;
        checkAuthStatusWithAuth(authInstance);
    };
    
    checkAuth();
}

function checkAuthStatusWithAuth(authInstance) {
    // Check current auth status
    onAuthStateChanged(authInstance, (user) => {
        if (!user) {
            // User not authenticated, redirect to index.html
            if (!redirecting) {
                redirecting = true;
                console.log('🔒 [Auth Check] User not authenticated, redirecting to login...');
                window.location.href = 'auth.html';
            }
        } else {
            console.log('✅ [Auth Check] User authenticated:', user.uid);
        }
    }, (error) => {
        console.error('❌ [Auth Check] Auth state change error:', error);
        // If there's an error, redirect to login for security
        if (!redirecting) {
            redirecting = true;
            window.location.href = 'auth.html';
        }
    });
}

// Run check after Firebase is ready
// Wait longer to ensure Firebase init is complete
setTimeout(() => {
    checkAuthStatus();
}, 300);

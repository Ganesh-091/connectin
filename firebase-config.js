// Import the functions you need from the SDKs you need
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js";
import { getAnalytics } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-analytics.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-database.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-storage.js";

// Your web app's Firebase configuration
const firebaseConfig = {
    apiKey: "AIzaSyAikNBbCt9b6e2hGQd1Nfx8JKUFTIa1lCc",
    authDomain: "cash-connection-f45ca.firebaseapp.com",
    databaseURL: "https://cash-connection-f45ca-default-rtdb.firebaseio.com",
    projectId: "cash-connection-f45ca",
    storageBucket: "cash-connection-f45ca.firebasestorage.app",
    messagingSenderId: "302416803525",
    appId: "1:302416803525:web:f6b03813169db15d35a2ac",
    measurementId: "G-284Q2YM11B"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
const auth = getAuth(app);
const db = getDatabase(app);
const storage = getStorage(app);

export { auth, db, storage };

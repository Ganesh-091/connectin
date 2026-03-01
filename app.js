import { auth, db, storage } from "./firebase-config.js";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js";
import { ref, set, push, onValue, update, get, child, query, orderByChild, startAt, onChildAdded, runTransaction, onChildChanged, equalTo } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-database.js";
import { ref as sRef, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-storage.js";

// DOM Elements
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const logoutBtn = document.getElementById('logout-btn');

// --- Authentication ---

// Register User
if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        console.log("Attempting registration...");
        const name = document.getElementById('reg-name').value;
        const mobile = document.getElementById('reg-mobile').value;
        const regNumber = document.getElementById('reg-number').value;
        const password = document.getElementById('reg-password').value;
        const branch = document.getElementById('reg-branch').value;
        const year = document.getElementById('reg-year').value;
        const file = document.getElementById('reg-pic').files[0];
        const pseudoEmail = `${mobile}@campus.app`; // Internal use only for Auth

        try {
            console.log("Creating auth user...");
            const userCredential = await createUserWithEmailAndPassword(auth, pseudoEmail, password);
            const user = userCredential.user;
            console.log("Auth successful, user UID:", user.uid);

            let profilePicUrl = "";
            if (file) {
                try {
                    console.log("Uploading profile picture...");
                    const storageRef = sRef(storage, `profile_pics/${user.uid}`);
                    await uploadBytes(storageRef, file);
                    profilePicUrl = await getDownloadURL(storageRef);
                    console.log("Profile picture uploaded:", profilePicUrl);
                } catch (imgError) {
                    console.error("Image upload failed (likely CORS):", imgError);
                    // Fallback to UI Avatars
                    profilePicUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random`;
                    console.log("Using fallback avatar:", profilePicUrl);
                }
            } else {
                // No file selected, use default avatar
                profilePicUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random`;
            }

            // Store user details in Realtime Database
            console.log("Saving to Realtime Database...");

            await set(ref(db, 'users/' + user.uid), {
                name: name,
                mobile: mobile,
                registerNumber: regNumber,
                branch: branch,
                year: year,
                profilePic: profilePicUrl,
                uid: user.uid,
                createdAt: new Date().toISOString()
            });

            console.log("Database save successful!");
            alert('Registration Successful! Redirecting to dashboard...');
            window.location.href = "dashboard.html";
        } catch (error) {
            console.error("Registration/Database Error:", error);
            if (error.code === 'PERMISSION_DENIED') {
                alert("Database Permission Denied! Please check your Realtime Database Rules.");
            } else {
                alert("Error: " + error.message);
            }
        }
    });
}

// Login User
if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        console.log("Login form submitted");


        const mobile = document.getElementById('login-mobile').value;
        const password = document.getElementById('login-password').value;
        const pseudoEmail = `${mobile}@campus.app`;

        console.log("Attempting login for:", pseudoEmail);

        try {
            await signInWithEmailAndPassword(auth, pseudoEmail, password);
            window.location.href = "dashboard.html";
        } catch (error) {
            console.error(error);
            alert("Login Failed: " + error.message);
        }
    });
}

// Logout User
if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
        try {
            await signOut(auth);
            window.location.href = "index.html";
        } catch (error) {
            console.error(error);
            alert("Logout Failed: " + error.message);
        }
    });
}

// Auth State Check
const checkAuth = () => {
    onAuthStateChanged(auth, (user) => {
        if (user) {
            if (window.location.pathname.includes('dashboard.html')) {
                loadUserInfo(user.uid);
                loadActiveRequests();
                loadMyRequests(user.uid);
            }
        } else {
            if (window.location.pathname.includes('dashboard.html')) {
                window.location.href = "index.html";
            }
        }
    });
};

checkAuth();

// --- Dashboard Logic ---

// Load User Info
function loadUserInfo(uid) {
    const userRef = ref(db, 'users/' + uid);
    onValue(userRef, (snapshot) => {
        const data = snapshot.val();
        if (data) {
            document.getElementById('user-name').innerText = data.name;

            // Setup Notifications for new requests
            setupNotifications(uid);
            // Setup Notifications for MY requests being accepted
            setupMyRequestNotifications(uid);
        }
    }, {
        onlyOnce: true
    });
}

// Notification Listener (New Requests)
function setupNotifications(currentUid) {
    const now = new Date().toISOString();
    const requestsRef = ref(db, 'requests');
    // Query for items with timestamp >= now
    const q = query(requestsRef, orderByChild('timestamp'), startAt(now));

    onChildAdded(q, (snapshot) => {
        const data = snapshot.val();
        // Notify if it's not my own request and it is Pending
        if (data && data.requesterId !== currentUid && data.status === 'Pending') {
            showNotification(`New Request: ₹${data.amount} from ${data.requesterName}`);
        }
    });
}

// Notification Listener (My Requests Accepted)
function setupMyRequestNotifications(currentUid) {
    const requestsRef = ref(db, 'requests');
    // We listen to all changes, but filter client-side for simplicity
    onChildChanged(requestsRef, (snapshot) => {
        const data = snapshot.val();
        if (data && data.requesterId === currentUid && data.status === 'Accepted') {
            // Alert user and redirect immediately as requested
            alert(`Your request for ₹${data.amount} was accepted by ${data.accepterName}! Press OK to view details.`);
            window.location.href = `transaction_details.html?requestId=${snapshot.key}`;
        }
    });
}

// UI Switching
window.showSection = (sectionId) => {
    document.querySelectorAll('.content-section').forEach(el => el.classList.add('hidden'));
    document.querySelectorAll('.action-card').forEach(el => el.classList.remove('active'));
    document.getElementById(sectionId).classList.remove('hidden');

    if (sectionId === 'request-cash-section') document.querySelector('[onclick="showSection(\'request-cash-section\')"]').classList.add('active');
    if (sectionId === 'active-requests-section') document.querySelector('[onclick="showSection(\'active-requests-section\')"]').classList.add('active');
    if (sectionId === 'my-requests-section') document.querySelector('[onclick="showSection(\'my-requests-section\')"]').classList.add('active');
};

// --- Geolocation Helper ---
function getCurrentLocation() {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
            reject(new Error("Geolocation is not supported by your browser"));
        } else {
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    resolve({
                        lat: position.coords.latitude,
                        lng: position.coords.longitude
                    });
                },
                (error) => {
                    reject(error);
                }
            );
        }
    });
}

// distance in km
function getDistanceFromLatLonInKm(lat1, lon1, lat2, lon2) {
    if (!lat1 || !lon1 || !lat2 || !lon2) return Infinity; // Treat missing location as far away

    var R = 6371; // Radius of the earth in km
    var dLat = deg2rad(lat2 - lat1);
    var dLon = deg2rad(lon2 - lon1);
    var a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    var d = R * c; // Distance in km
    return d;
}

function deg2rad(deg) {
    return deg * (Math.PI / 180);
}

// Request Cash
const requestForm = document.getElementById('request-form');
if (requestForm) {
    requestForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const submitBtn = requestForm.querySelector('button[type="submit"]');
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.innerText = "Submitting...";
        }

        const amount = document.getElementById('req-amount').value;
        const message = document.getElementById('req-message').value;
        const user = auth.currentUser;

        if (!user) {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.innerText = "Request Cash";
            }
            return;
        }

        try {
            // Get Location
            let location = { lat: null, lng: null };
            try {
                const pos = await getCurrentLocation();
                location = pos;
            } catch (locError) {
                console.warn("Location access denied or failed:", locError);
                if (!confirm("We couldn't get your location. Your request will only be visible to people globally (or not at all if strict mode). Continue?")) {
                    if (submitBtn) {
                        submitBtn.disabled = false;
                        submitBtn.innerText = "Request Cash";
                    }
                    return;
                }
            }

            // Fetch fresh user data
            const userSnapshot = await get(child(ref(db), `users/${user.uid}`));
            if (!userSnapshot.exists()) throw new Error("User profile not found");
            const userData = userSnapshot.val();

            // Push new request
            const newRequestRef = push(ref(db, 'requests'));
            await set(newRequestRef, {
                requesterId: user.uid,
                requesterName: userData.name,
                requesterMobile: userData.mobile,
                requesterRegNum: userData.registerNumber,
                amount: amount,
                message: message,
                status: "Pending",
                timestamp: new Date().toISOString(),
                lat: location.lat,
                lng: location.lng
            });

            alert('Request Submitted!');
            requestForm.reset();
            showSection('my-requests-section');
        } catch (error) {
            console.error(error);
            alert("Error submitting request: " + error.message);
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.innerText = "Request Cash";
            }
        }
    });
}

// Load Active Requests
async function loadActiveRequests() {
    const requestsRef = ref(db, 'requests');
    const container = document.getElementById('active-requests-list');

    let myLocation = null;
    try {
        container.innerHTML = '<p class="text-muted text-center">Getting your location...</p>';
        myLocation = await getCurrentLocation();
    } catch (e) {
        container.innerHTML = '<p class="text-muted text-center">Location access needed to see nearby requests.</p>';
        return;
    }

    onValue(requestsRef, (snapshot) => {
        container.innerHTML = '';
        const requests = snapshot.val();

        if (!requests) {
            container.innerHTML = '<p class="text-muted text-center">No active requests found.</p>';
            return;
        }

        // Convert object to array, Filter Pending, Filter Distance <= 0.5km
        const requestsArr = Object.entries(requests)
            .map(([key, data]) => {
                const dist = getDistanceFromLatLonInKm(myLocation.lat, myLocation.lng, data.lat, data.lng);
                return { key, ...data, dist };
            })
            .filter(item => {
                // Must be Pending
                if (item.status !== 'Pending') return false;
                // Must be within 500m (0.5km)
                // If request has no location, it is hidden (infinity)
                return item.dist <= 0.5;
            })
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

        if (requestsArr.length === 0) {
            container.innerHTML = '<p class="text-muted text-center">No active requests found within 500m.</p>';
            return;
        }

        requestsArr.forEach((data) => {
            // Don't show own requests in "Active Requests" to Accept
            if (auth.currentUser && data.requesterId === auth.currentUser.uid) return;

            const card = document.createElement('div');
            card.className = 'request-card';

            // Format distance
            let distDisplay = data.dist < 1 ? `${Math.round(data.dist * 1000)}m` : `${data.dist.toFixed(1)}km`;

            card.innerHTML = `
                <div class="request-header" style="align-items: flex-start;">
                    <div style="display: flex; flex-direction: column;">
                        <div ondblclick="window.location.href='profile_public.html?uid=${data.requesterId}'" style="cursor: pointer; color: inherit; display: inline-block; user-select: none;" title="Double tap to view profile">
                            <span class="requester-name" style="font-size: 1.1rem; font-weight: 600;">${data.requesterName}</span>
                        </div>
                        <small class="text-muted text-sm"><i class="fas fa-map-marker-alt" style="color: var(--primary-color);"></i> ${distDisplay} away • ${new Date(data.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small>
                    </div>
                    <span class="request-amount" style="font-size: 1.25rem;">₹${data.amount}</span>
                </div>
                <p class="request-message" style="margin: 0.75rem 0; font-size: 0.95rem;">${data.message || 'Need cash, please help.'}</p>
                <div class="request-actions">
                    <button class="btn btn-accept w-full" style="border-radius: var(--radius-pill); font-size: 0.95rem; min-height: 44px;" onclick="acceptRequest('${data.key}')">Accept Request</button>
                </div>
             `;
            container.appendChild(card);
        });
    });
}

// Load My Requests
function loadMyRequests(uid) {
    const requestsRef = ref(db, 'requests');
    const myRequestsQuery = query(requestsRef, orderByChild('requesterId'), equalTo(uid));
    const container = document.getElementById('my-requests-list');

    onValue(myRequestsQuery, (snapshot) => {
        container.innerHTML = '';

        if (!snapshot.exists()) {
            container.innerHTML = '<p class="text-muted text-center mt-8">You haven\'t made any requests yet.</p>';
            return;
        }

        const requests = snapshot.val();

        // Sort by timestamp (client-side sort after query)
        const sortedRequests = Object.entries(requests)
            .sort(([, a], [, b]) => new Date(b.timestamp) - new Date(a.timestamp));

        sortedRequests.forEach(([key, data]) => {
            const card = document.createElement('div');
            card.className = 'request-card';

            let statusClass = data.status === 'Accepted' ? 'status-accepted' : 'status-pending';
            let extraContent = '';

            if (data.status === 'Accepted') {
                extraContent = `
                    <div class="contact-details mt-2">
                        <h4 style="color: var(--success-color); font-size: 0.95rem;"><i class="fas fa-check-circle"></i> Accepted!</h4>
                        <button class="btn btn-small w-full mt-2" style="border-radius: var(--radius-pill); background-color: var(--primary-light); color: var(--primary-color);" onclick="window.location.href='transaction_details.html?requestId=${key}'">View Partner Details</button>
                    </div>
                `;
            }

            card.innerHTML = `
                <div class="request-header" style="align-items: center;">
                    <span class="status-badge ${statusClass}" style="border-radius: var(--radius-pill); font-size: 0.7rem;">${data.status}</span>
                    <span class="request-amount" style="font-size: 1.25rem;">₹${data.amount}</span>
                </div>
                <p class="request-message mt-2" style="font-size: 0.95rem;">${data.message || 'No message'}</p>
                ${extraContent}
            `;
            container.appendChild(card);
        });
    });
}

// Accept Request
window.acceptRequest = async (requestId) => {
    const user = auth.currentUser;
    if (!user) return;

    if (!confirm("Are you sure you want to accept this request?")) return;

    try {
        const userSnapshot = await get(child(ref(db), `users/${user.uid}`));
        const userData = userSnapshot.val();

        const requestRef = ref(db, 'requests/' + requestId);

        await runTransaction(requestRef, (request) => {
            if (request) {
                if (request.status === 'Pending') {
                    request.status = 'Accepted';
                    request.accepterId = user.uid;
                    request.accepterName = userData.name;
                    request.accepterMobile = userData.mobile;
                    request.accepterRegNum = userData.registerNumber;
                    return request;
                } else {
                    // Abort if already accepted
                    return;
                }
            }
            return request;
        });

        // Check if we actually updated it (transaction result checks are complex in simple JS, 
        // so we'll just re-fetch or assume success if no error thrown, but let's verify status)
        const updatedSnap = await get(requestRef);
        const updatedval = updatedSnap.val();

        if (updatedval.accepterId === user.uid) {
            alert("Request Accepted! Redirecting to details...");
            window.location.href = `transaction_details.html?requestId=${requestId}`;
        } else {
            alert("This request was just accepted by someone else.");
            loadActiveRequests(); // Refresh UI
        }

    } catch (e) {
        console.error(e);
        alert("Error accepting request: " + e.message);
    }
};

// Notification
function showNotification(message) {
    const toast = document.createElement('div');
    toast.className = 'toast-notification';
    // Remove inline styles as they are now in CSS class .toast-notification
    toast.innerText = message;
    document.body.appendChild(toast);
    setTimeout(() => { toast.remove(); }, 5000);
}

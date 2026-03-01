import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js";
import { ref, get, child, update } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-database.js";

onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "index.html";
        return;
    }

    try {
        // Fetch User Info
        const userSnapshot = await get(child(ref(db), `users/${user.uid}`));
        if (userSnapshot.exists()) {
            const userData = userSnapshot.val();

            // Set basic UI elements
            document.getElementById('profile-username').innerText = userData.name.split(' ')[0]; // First name
            document.getElementById('profile-fullname').innerText = userData.name;
            document.getElementById('profile-reg').innerText = userData.registerNumber || '--';
            document.getElementById('profile-branch').innerText = userData.branch || '--';
            document.getElementById('profile-year').innerText = userData.year || '--';
            document.getElementById('profile-mobile').innerText = userData.mobile || '--';

            // Set Bio
            const bioText = document.getElementById('profile-bio-text');
            if (bioText) {
                if (userData.bio && userData.bio.trim() !== "") {
                    bioText.innerText = userData.bio;
                    bioText.style.fontStyle = 'normal';
                } else {
                    bioText.innerText = 'No bio added yet.';
                    bioText.style.fontStyle = 'italic';
                }
            }

            // --- Edit Profile Logic ---
            const editBtn = document.getElementById('edit-info-btn');
            const editModal = document.getElementById('edit-profile-modal');
            const editOverlay = document.getElementById('edit-profile-overlay');
            const closeEditBtn = document.getElementById('close-edit-modal-btn');
            const editForm = document.getElementById('edit-profile-form');

            if (editBtn && editModal && editOverlay) {
                function openEditModal() {
                    // Populate current data
                    document.getElementById('edit-name').value = userData.name || '';
                    document.getElementById('edit-branch').value = userData.branch || '';
                    document.getElementById('edit-year').value = userData.year || '';
                    document.getElementById('edit-bio').value = userData.bio || '';

                    editModal.style.visibility = 'visible';
                    editModal.style.opacity = '1';
                    editModal.style.transform = 'translate(-50%, -50%) scale(1)';
                    editOverlay.style.visibility = 'visible';
                    editOverlay.style.opacity = '1';
                }

                function closeEditModal() {
                    editModal.style.opacity = '0';
                    editModal.style.transform = 'translate(-50%, -40%) scale(0.95)';
                    editOverlay.style.opacity = '0';
                    setTimeout(() => {
                        editModal.style.visibility = 'hidden';
                        editOverlay.style.visibility = 'hidden';
                    }, 300);
                }

                editBtn.addEventListener('click', openEditModal);
                if (closeEditBtn) closeEditBtn.addEventListener('click', closeEditModal);
                editOverlay.addEventListener('click', closeEditModal);

                // Handle Form Submit
                if (editForm) {
                    editForm.addEventListener('submit', async (e) => {
                        e.preventDefault();
                        const submitButton = editForm.querySelector('button[type="submit"]');
                        if (submitButton) submitButton.innerText = "Saving...";

                        const newName = document.getElementById('edit-name').value.trim();
                        const newBranch = document.getElementById('edit-branch').value.trim();
                        const newYear = document.getElementById('edit-year').value.trim();
                        const newBio = document.getElementById('edit-bio').value.trim();

                        try {
                            const updates = {};
                            updates[`users/${user.uid}/name`] = newName;
                            updates[`users/${user.uid}/branch`] = newBranch;
                            updates[`users/${user.uid}/year`] = newYear;
                            updates[`users/${user.uid}/bio`] = newBio;

                            await update(ref(db), updates);

                            // Update local variables and UI
                            userData.name = newName;
                            userData.branch = newBranch;
                            userData.year = newYear;
                            userData.bio = newBio;

                            document.getElementById('profile-username').innerText = newName.split(' ')[0];
                            document.getElementById('profile-fullname').innerText = newName;
                            document.getElementById('profile-branch').innerText = newBranch || '--';
                            document.getElementById('profile-year').innerText = newYear || '--';

                            if (bioText) {
                                if (newBio) {
                                    bioText.innerText = newBio;
                                    bioText.style.fontStyle = 'normal';
                                } else {
                                    bioText.innerText = 'No bio added yet.';
                                    bioText.style.fontStyle = 'italic';
                                }
                            }

                            closeEditModal();
                            alert("Profile updated successfully!");

                        } catch (err) {
                            console.error("Error updating profile:", err);
                            alert("Failed to update profile.");
                        } finally {
                            if (submitButton) submitButton.innerText = "Save Changes";
                        }
                    });
                }
            }
            // --- End Edit Profile Logic ---

            // Set profile image
            const profileImg = document.getElementById('profile-img');
            if (userData.profilePic) {
                profileImg.src = userData.profilePic;
            } else {
                profileImg.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(userData.name)}&background=random`;
            }
        }

        // Calculate Stats (Requests Accepted, Score, and Friends)
        const requestsSnapshot = await get(ref(db, 'requests'));
        let acceptedCount = 0;
        let friendsMap = {}; // Maps partnerUid -> count of transactions
        let friendsList = []; // Array of user objects who are friends
        let lastHelpTimestamp = null;

        if (requestsSnapshot.exists()) {
            const allRequests = requestsSnapshot.val();
            Object.values(allRequests).forEach(req => {
                // If it is an Accepted request
                if (req.status === 'Accepted') {
                    // Check if the current user was involved
                    let isRequester = req.requesterId === user.uid;
                    let isAccepter = req.accepterId === user.uid;

                    if (isRequester || isAccepter) {
                        // Count towards acceptedCount only if they GAVE the money (accepter)
                        if (isAccepter) {
                            acceptedCount++;
                        }

                        // Determine the partner's UID
                        let partnerId = isRequester ? req.accepterId : req.requesterId;

                        // Increment transaction count with this partner
                        if (partnerId) {
                            friendsMap[partnerId] = (friendsMap[partnerId] || 0) + 1;
                        }

                        // Track last active date for penalty
                        if (isAccepter && req.timestamp) {
                            if (!lastHelpTimestamp || new Date(req.timestamp) > new Date(lastHelpTimestamp)) {
                                lastHelpTimestamp = req.timestamp;
                            }
                        }
                    }
                }
            });
        }

        document.getElementById('requests-accepted').innerText = acceptedCount;

        // Process Friends (Count >= 2)
        const partnerIds = Object.keys(friendsMap);
        for (const pid of partnerIds) {
            if (friendsMap[pid] >= 2) { // Logic: 2 or more transactions = Friends
                // Fetch this friend's user details
                const friendSnap = await get(child(ref(db), `users/${pid}`));
                if (friendSnap.exists()) {
                    friendsList.push({ ...friendSnap.val(), uid: pid });
                }
            }
        }

        // Render Friends List
        document.getElementById('friends-count').innerText = friendsList.length;
        const friendsContainer = document.getElementById('friends-list');
        const noFriendsText = document.getElementById('no-friends-text');

        if (friendsList.length > 0) {
            if (noFriendsText) noFriendsText.style.display = 'none';
            // Clear loading/default text
            friendsContainer.innerHTML = '';

            friendsList.forEach(friend => {
                let friendPic = friend.profilePic || `https://ui-avatars.com/api/?name=${encodeURIComponent(friend.name)}&background=random`;
                let friendFirstName = friend.name.split(' ')[0];

                const friendItem = document.createElement('div');
                friendItem.style.display = 'flex';
                friendItem.style.flexDirection = 'column';
                friendItem.style.alignItems = 'center';
                friendItem.style.minWidth = '60px';

                friendItem.innerHTML = `
                    <div ondblclick="window.location.href='profile_public.html?uid=${friend.uid}'" style="cursor: pointer; display: flex; flex-direction: column; align-items: center; color: inherit; user-select: none;" title="Double tap to view profile">
                        <img src="${friendPic}" alt="${friendFirstName}" style="width: 50px; height: 50px; border-radius: 50%; object-fit: cover; border: 2px solid var(--border-color); margin-bottom: 4px; pointer-events: none;">
                        <span style="font-size: 0.8rem; font-weight: 500; color: var(--text-primary); text-align: center; pointer-events: none;">${friendFirstName}</span>
                    </div>
                `;
                friendsContainer.appendChild(friendItem);
            });
        } else {
            if (noFriendsText) noFriendsText.style.display = 'block';
        }

        // Fetch and Render Feedback
        const feedbackSnapshot = await get(child(ref(db), `feedbacks/${user.uid}`));
        const feedbackListContainer = document.getElementById('feedback-list');
        const noFeedbackText = document.getElementById('no-feedback-text');

        let totalRating = 0;
        let feedbackCount = 0;
        let feedbackArray = [];

        if (feedbackSnapshot.exists()) {
            const allFeedback = feedbackSnapshot.val();
            Object.values(allFeedback).forEach(fb => {
                feedbackArray.push(fb);
                totalRating += fb.rating;
                feedbackCount++;
            });
        }

        if (feedbackCount > 0) {
            // Update Average Rating Stat
            const avgRating = (totalRating / feedbackCount).toFixed(1);
            document.getElementById('user-rating-avg').innerText = avgRating;

            // Sort newest first
            feedbackArray.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

            if (noFeedbackText) noFeedbackText.style.display = 'none';
            if (feedbackListContainer) feedbackListContainer.innerHTML = ''; // Clear default

            feedbackArray.forEach(fb => {
                // Generate Star string
                let starsHtml = '';
                for (let i = 1; i <= 5; i++) {
                    starsHtml += `<i class="fa${i <= fb.rating ? 's' : 'r'} fa-star" style="color: #FFD700; font-size: 0.85rem;"></i>`;
                }

                const dateStr = new Date(fb.timestamp).toLocaleDateString();

                const fbItem = document.createElement('div');
                fbItem.style.padding = '1rem';
                fbItem.style.border = '1px solid var(--border-color)';
                fbItem.style.borderRadius = 'var(--radius-md)';
                fbItem.style.backgroundColor = 'var(--bg-color)';

                fbItem.innerHTML = `
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 0.5rem;">
                        <div>
                            <span style="font-weight: 600; font-size: 0.95rem; color: var(--text-primary);">${fb.fromUserName}</span>
                            <div style="margin-top: 0.2rem;">${starsHtml}</div>
                        </div>
                        <span style="font-size: 0.75rem; color: var(--text-secondary);">${dateStr}</span>
                    </div>
                    <p style="font-size: 0.9rem; color: var(--text-secondary); font-style: italic; margin-bottom: 0; line-height: 1.4;">"${fb.comment}"</p>
                `;
                feedbackListContainer.appendChild(fbItem);
            });
        } else {
            document.getElementById('user-rating-avg').innerText = '0.0';
        }

        // Calculate Final Score
        // Formula: 70% based on helps (35pts per help), 30% based on feedback (up to 15pts per help)
        let avgRatingNum = feedbackCount > 0 ? (totalRating / feedbackCount) : 5; // Assume 5 stars if no feedback
        let helpScore = acceptedCount * 35;
        let feedbackScore = acceptedCount * (avgRatingNum / 5) * 15;
        let finalScore = Math.round(helpScore + feedbackScore);

        // Inactivity Penalty: -3 points if no helps in the last 7 days
        if (lastHelpTimestamp) {
            const daysSinceLastHelp = (Date.now() - new Date(lastHelpTimestamp).getTime()) / (1000 * 3600 * 24);
            if (daysSinceLastHelp > 7) {
                finalScore -= 3;
            }
        } else if (acceptedCount === 0) {
            // Flat -3 penalty if they have never helped and thus have 0 activity
            finalScore -= 3;
        }

        if (finalScore < 0) finalScore = 0;

        const scoreElement = document.getElementById('user-score');
        if (scoreElement) {
            scoreElement.innerText = finalScore;
        }

    } catch (error) {
        console.error("Error loading profile data:", error);
        alert("Failed to load profile data.");
    }
});

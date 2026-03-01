import { auth, db } from './firebase-config.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.4.0/firebase-auth.js';
import { ref, get, child, query, orderByChild, equalTo } from 'https://www.gstatic.com/firebasejs/10.4.0/firebase-database.js';

document.addEventListener('DOMContentLoaded', () => {
    // Get UID from URL
    const urlParams = new URLSearchParams(window.location.search);
    const targetUid = urlParams.get('uid');

    if (!targetUid) {
        alert("No user specified.");
        window.location.href = 'dashboard.html';
        return;
    }

    onAuthStateChanged(auth, async (currentUser) => {
        if (currentUser) {
            try {
                // 1. Fetch Target User Data
                const userSnapshot = await get(child(ref(db), `users/${targetUid}`));
                if (!userSnapshot.exists()) {
                    alert("User not found.");
                    window.location.href = 'dashboard.html';
                    return;
                }
                const userData = userSnapshot.val();

                // Populate Profile Header
                document.getElementById('profile-fullname').innerText = userData.name;
                document.getElementById('profile-username').innerText = userData.name.split(' ')[0] + "'s Profile";
                document.getElementById('profile-branch').innerText = userData.branch || '--';
                document.getElementById('profile-year').innerText = userData.year || '--';

                // Only show mobile if they are friends (has > 1 transaction) or if it's their own public profile (edge case)
                // We'll evaluate friendship below when calculating stats

                const bioText = document.getElementById('profile-bio-text');
                if (userData.bio) {
                    bioText.innerText = userData.bio;
                    bioText.style.fontStyle = 'normal';
                } else {
                    bioText.innerText = 'No bio added yet.';
                    bioText.style.fontStyle = 'italic';
                }

                const profileImg = document.getElementById('profile-img');
                if (userData.profilePic) {
                    profileImg.src = userData.profilePic;
                } else {
                    profileImg.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(userData.name)}&background=random`;
                }

                // 2. Calculate Stats (Helped, Score, Active Requests, Friendship with current user)
                const requestsSnapshot = await get(ref(db, 'requests'));
                let acceptedCount = 0;
                let friendsMap = {};
                let lastHelpTimestamp = null;
                let isFriendWithViewer = false;
                let viewerInteractionCount = 0;

                const activeRequestsContainer = document.getElementById('active-requests-feed');
                const noRequestsText = document.getElementById('no-requests-text');
                let hasActiveRequests = false;

                if (requestsSnapshot.exists()) {
                    const allRequests = requestsSnapshot.val();
                    activeRequestsContainer.innerHTML = ''; // clear loading state

                    Object.entries(allRequests).forEach(([reqId, req]) => {
                        // Stat Calculation
                        if (req.status === 'Accepted') {
                            let isTargetRequester = req.requesterId === targetUid;
                            let isTargetAccepter = req.accepterId === targetUid;

                            if (isTargetRequester || isTargetAccepter) {
                                if (isTargetAccepter) {
                                    acceptedCount++;
                                    if (req.timestamp) {
                                        if (!lastHelpTimestamp || new Date(req.timestamp) > new Date(lastHelpTimestamp)) {
                                            lastHelpTimestamp = req.timestamp;
                                        }
                                    }
                                }

                                let partnerId = isTargetRequester ? req.accepterId : req.requesterId;
                                if (partnerId) {
                                    friendsMap[partnerId] = (friendsMap[partnerId] || 0) + 1;
                                    if (partnerId === currentUser.uid) {
                                        viewerInteractionCount++;
                                    }
                                }
                            }
                        }

                        // Active dashboard request rendering
                        if (req.requesterId === targetUid && req.status === 'Open') {
                            hasActiveRequests = true;
                            if (noRequestsText) noRequestsText.style.display = 'none';

                            const reqTime = req.timestamp ? new Date(req.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

                            const reqCard = document.createElement('div');
                            reqCard.style.padding = '1rem';
                            reqCard.style.border = '1px solid var(--border-color)';
                            reqCard.style.borderRadius = 'var(--radius-lg)';
                            reqCard.style.backgroundColor = 'var(--bg-color)';
                            reqCard.style.marginBottom = '1rem';
                            reqCard.style.boxShadow = 'var(--shadow-sm)';

                            reqCard.innerHTML = `
                                <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                                    <div>
                                        <h4 style="margin: 0; font-size: 1.1rem; color: var(--text-primary);">&#8377;${req.amount}</h4>
                                        <p style="margin: 0.25rem 0 0 0; font-size: 0.9rem; color: var(--text-secondary);">${req.message || 'Cash needed'}</p>
                                    </div>
                                    <span style="font-size: 0.8rem; color: var(--text-secondary);">${reqTime}</span>
                                </div>
                            `;
                            activeRequestsContainer.appendChild(reqCard);
                        }
                    });
                }

                if (!hasActiveRequests && noRequestsText) {
                    noRequestsText.style.display = 'block';
                }

                // Determine if friend (>= 2 interactions) to show mobile
                if (viewerInteractionCount >= 2 || targetUid === currentUser.uid) {
                    document.getElementById('mobile-container').style.display = 'block';
                    document.getElementById('profile-mobile').innerText = userData.mobile || '--';
                }

                // Friends logic
                let friendsCount = 0;
                Object.values(friendsMap).forEach(count => {
                    if (count >= 2) friendsCount++;
                });

                document.getElementById('requests-accepted').innerText = acceptedCount;
                document.getElementById('friends-count').innerText = friendsCount;

                // 3. Fetch and Render Feedback
                const feedbackSnapshot = await get(child(ref(db), `feedbacks/${targetUid}`));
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

                let avgRatingNum = 5; // Default

                if (feedbackCount > 0) {
                    avgRatingNum = totalRating / feedbackCount;
                    document.getElementById('user-rating-avg').innerText = avgRatingNum.toFixed(1);

                    feedbackArray.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
                    if (noFeedbackText) noFeedbackText.style.display = 'none';
                    if (feedbackListContainer) feedbackListContainer.innerHTML = '';

                    feedbackArray.forEach(fb => {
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

                // Final Score Calculation
                let helpScore = acceptedCount * 35;
                let feedbackScore = acceptedCount * (avgRatingNum / 5) * 15;
                let finalScore = Math.round(helpScore + feedbackScore);

                if (lastHelpTimestamp) {
                    const daysSinceLastHelp = (Date.now() - new Date(lastHelpTimestamp).getTime()) / (1000 * 3600 * 24);
                    if (daysSinceLastHelp > 7) finalScore -= 3;
                } else if (acceptedCount === 0) {
                    finalScore -= 3;
                }
                if (finalScore < 0) finalScore = 0;

                document.getElementById('user-score').innerText = finalScore;

            } catch (error) {
                console.error("Error loading public profile data:", error);
                alert("Failed to load profile data.");
            }
        } else {
            // Not logged in
            window.location.href = 'index.html';
        }
    });
});

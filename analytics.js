import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js";
import { ref, onValue } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-database.js";

// Chart Instances (to allow destruction/re-rendering if needed)
let statusChart, requesterChart, activityChart;

onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "index.html";
        return;
    }

    try {
        const requestsRef = ref(db, 'requests');
        onValue(requestsRef, (snapshot) => {
            if (snapshot.exists()) {
                const allRequests = snapshot.val();
                processAndRenderCharts(allRequests, user.uid);
            } else {
                console.log("No request data found for analytics.");
                // Render empty charts or a message
                processAndRenderCharts({}, user.uid);
            }
        });
    } catch (error) {
        console.error("Error loading analytics data:", error);
    }
});

function processAndRenderCharts(requestsObj, currentUserId) {
    // Filter requests to only those involving the current user
    const requests = Object.values(requestsObj).filter(req =>
        req.requesterId === currentUserId || req.accepterId === currentUserId
    );

    // 1. Basic Stats
    const totalRequests = requests.length;
    const completedRequests = requests.filter(r => r.status === 'Accepted').length;

    document.getElementById('stat-total').innerText = totalRequests;
    document.getElementById('stat-completed').innerText = completedRequests;

    // 2. Request Statuses (Pie Chart)
    const statusCounts = requests.reduce((acc, req) => {
        acc[req.status] = (acc[req.status] || 0) + 1;
        return acc;
    }, {});

    renderStatusPieChart(statusCounts);

    // 3. Top Interactors (Bar Chart)
    const interactorsCounts = requests.reduce((acc, req) => {
        // Find the other person in the transaction
        let otherName = "Unknown";
        if (req.requesterId === currentUserId) {
            if (req.accepterName) otherName = req.accepterName;
            else if (req.status === 'Pending') return acc; // No interactor yet
        } else if (req.accepterId === currentUserId) {
            otherName = req.requesterName || "Unknown";
        }

        acc[otherName] = (acc[otherName] || 0) + 1;
        return acc;
    }, {});

    // Sort and get top 5
    const sortedInteractors = Object.entries(interactorsCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);

    renderRequesterBarChart(sortedInteractors);

    // 4. Activity Over Time (Line Chart)
    // Assuming timestamp exists and is a parsable date string or milliseconds
    const dailyCounts = requests.reduce((acc, req) => {
        if (req.timestamp) {
            // Very basic grouping by date string (e.g., "2023-10-27")
            // If timestamp is like "10/27/2023, 10:00:00 AM", we split by comma
            let dateStr = "Unknown Date";
            if (typeof req.timestamp === 'string') {
                dateStr = req.timestamp.split(',')[0];
            } else if (typeof req.timestamp === 'number') {
                dateStr = new Date(req.timestamp).toLocaleDateString();
            }

            acc[dateStr] = (acc[dateStr] || 0) + 1;
        }
        return acc;
    }, {});

    renderActivityLineChart(dailyCounts);
}

// Chart Renderers using Chart.js
function renderStatusPieChart(data) {
    if (statusChart) {
        statusChart.destroy();
    }
    const ctx = document.getElementById('statusPieChart').getContext('2d');

    const labels = Object.keys(data);
    const values = Object.values(data);

    // Colors matching CSS variables where possible
    const bgColors = labels.map(label => {
        if (label === 'Pending') return '#f59e0b'; // warning
        if (label === 'Accepted') return '#10b981'; // success
        if (label === 'Rejected') return '#ef4444'; // danger
        return '#4361ee'; // primary fallback
    });

    statusChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: labels,
            datasets: [{
                data: values,
                backgroundColor: bgColors,
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: { position: 'bottom' }
            }
        }
    });
}

function renderRequesterBarChart(sortedData) {
    if (requesterChart) {
        requesterChart.destroy();
    }
    const ctx = document.getElementById('requesterBarChart').getContext('2d');

    const labels = sortedData.map(item => item[0]);
    const values = sortedData.map(item => item[1]);

    requesterChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Number of Requests',
                data: values,
                backgroundColor: '#4361ee', // Primary color
                borderRadius: 4
            }]
        },
        options: {
            responsive: true,
            scales: {
                y: { beginAtZero: true, ticks: { stepSize: 1 } }
            },
            plugins: {
                legend: { display: false }
            }
        }
    });
}

function renderActivityLineChart(dailyData) {
    if (activityChart) {
        activityChart.destroy();
    }
    const ctx = document.getElementById('activityLineChart').getContext('2d');

    // Sort dates chronologically if possible (assuming standard Date sort works on keys)
    const labels = Object.keys(dailyData).sort((a, b) => new Date(a) - new Date(b));
    const values = labels.map(label => dailyData[label]);

    activityChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Requests per Day',
                data: values,
                borderColor: '#10b981', // Success color
                backgroundColor: 'rgba(16, 185, 129, 0.1)',
                borderWidth: 2,
                fill: true,
                tension: 0.3 // Smooth curves
            }]
        },
        options: {
            responsive: true,
            scales: {
                y: { beginAtZero: true, ticks: { stepSize: 1 } }
            }
        }
    });
}

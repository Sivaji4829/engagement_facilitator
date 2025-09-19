document.addEventListener('DOMContentLoaded', () => {
    // --- STATE MANAGEMENT ---
    let fullStudentData = []; // The original, unfiltered data from the server
    let searchTerm = '';
    let activeFilter = 'all';
    let displayedCount = 10; // For pagination
    const PAGE_SIZE = 10;
    let websocket; // To hold the WebSocket connection

    // --- DOM ELEMENT SELECTORS ---
    const dom = {
        statusIndicators: [document.getElementById('status-indicator-desktop'), document.getElementById('status-indicator-mobile')],
        statusTexts: [document.getElementById('status-text-desktop'), document.getElementById('status-text-mobile')],
        studentTableBody: document.getElementById('student-table-body'),
        studentCardContainer: document.getElementById('student-card-container'),
        noDataMessage: document.getElementById('no-data-message'),
        menuBtn: document.getElementById('menu-btn'),
        mobileMenu: document.getElementById('mobile-menu'),
        searchInputs: [document.getElementById('search-input'), document.getElementById('search-input-desktop')],
        filterChipContainers: [document.getElementById('filter-chips'), document.getElementById('filter-chips-desktop')],
        downloadCsvBtns: [document.getElementById('download-csv'), document.getElementById('download-csv-mobile')],
        downloadPdfBtns: [document.getElementById('download-pdf'), document.getElementById('download-pdf-mobile')],
        leaderboard: document.getElementById('leaderboard'),
        liveFeed: document.getElementById('live-feed'),
        loadMoreBtn: document.getElementById('load-more-btn'),
        uploadArea: document.getElementById('upload-area'),
        fileInput: document.getElementById('file-input'),
        uploadText: document.getElementById('upload-text'),
        uploadStatus: document.getElementById('upload-status'),
    };
    let engagementChart = null;

    // --- HELPER FUNCTIONS ---
    const debounce = (func, delay) => {
        let timeout;
        return (...args) => {
            clearTimeout(timeout);
            timeout = setTimeout(() => func.apply(this, args), delay);
        };
    };

    // --- INITIALIZATION ---
    function initialize() {
        setupEventListeners();
        setupUploadArea();
        populateFilterChips();
        loadOfflineData();
        connectWebSocket();
        requestNotificationPermission();
    }

    function setupEventListeners() {
        dom.menuBtn.addEventListener('click', () => dom.mobileMenu.classList.toggle('hidden'));
        const debouncedSearch = debounce(handleSearch, 300);
        dom.searchInputs.forEach(input => input.addEventListener('input', debouncedSearch));
        dom.filterChipContainers.forEach(c => c.addEventListener('click', handleFilter));
        dom.downloadCsvBtns.forEach(b => b.addEventListener('click', () => downloadReport('csv')));
        dom.downloadPdfBtns.forEach(b => b.addEventListener('click', () => downloadReport('pdf')));
        dom.loadMoreBtn.addEventListener('click', handleLoadMore);
    }

    // --- FILE UPLOAD LOGIC ---
    function setupUploadArea() {
        dom.fileInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) handleFileUpload(file);
        });

        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
            dom.uploadArea.addEventListener(eventName, preventDefaults, false);
        });

        function preventDefaults(e) {
            e.preventDefault();
            e.stopPropagation();
        }

        ['dragenter', 'dragover'].forEach(eventName => {
            dom.uploadArea.addEventListener(eventName, () => dom.uploadArea.classList.add('upload-area-active'), false);
        });

        ['dragleave', 'drop'].forEach(eventName => {
            dom.uploadArea.addEventListener(eventName, () => dom.uploadArea.classList.remove('upload-area-active'), false);
        });

        dom.uploadArea.addEventListener('drop', (e) => {
            const file = e.dataTransfer.files[0];
            if (file) handleFileUpload(file);
        }, false);
    }

    async function handleFileUpload(file) {
        dom.uploadText.textContent = file.name;
        dom.uploadStatus.textContent = 'Uploading and analyzing...';
        dom.uploadStatus.className = 'mt-4 text-sm text-yellow-400';

        const formData = new FormData();
        formData.append('file', file);

        try {
            const response = await fetch('http://localhost:8000/api/upload-and-analyze', {
                method: 'POST',
                body: formData,
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.detail || 'Analysis failed.');
            }

            const reportData = await response.json();
            
            dom.uploadStatus.textContent = `Successfully analyzed ${file.name}.`;
            dom.uploadStatus.className = 'mt-4 text-sm text-green-400';
            
            if (websocket && websocket.readyState === WebSocket.OPEN) websocket.close();
            updateStatus('Displaying Uploaded Data (Live updates paused)', 'bg-purple-500');
            
            fullStudentData = reportData;
            resetAndRender();
            addActivityToFeed(`Displayed analysis from uploaded file: ${file.name}`);
            
        } catch (error) {
            console.error('Upload Error:', error);
            dom.uploadStatus.textContent = `Error: ${error.message}`;
            dom.uploadStatus.className = 'mt-4 text-sm text-red-400';
        }
    }
    
    // --- EVENT HANDLERS ---
    function handleSearch(e) {
        searchTerm = e.target.value.toLowerCase();
        dom.searchInputs.forEach(el => el.value = e.target.value);
        resetAndRender();
    }
    function handleFilter(e) {
        if (e.target.classList.contains('filter-chip')) {
            activeFilter = e.target.dataset.filter;
            document.querySelectorAll('.filter-chip').forEach(chip => {
                chip.classList.toggle('active', chip.dataset.filter === activeFilter);
            });
            resetAndRender();
        }
    }
    function handleLoadMore() {
        displayedCount += PAGE_SIZE;
        filterAndRender();
    }
    function downloadReport(format) {
        window.location.href = `http://localhost:8000/api/download-report?format=${format}`;
    }

    // --- CORE LOGIC ---
    function resetAndRender() {
        displayedCount = PAGE_SIZE;
        filterAndRender();
    }

    function filterAndRender() {
        let filteredData = [...fullStudentData];
        if (activeFilter !== 'all') filteredData = filteredData.filter(s => s.engagement_pattern === activeFilter);
        if (searchTerm) filteredData = filteredData.filter(s => s.student_id.toLowerCase().includes(searchTerm));

        renderStudentList(filteredData.slice(0, displayedCount));
        updateChart(filteredData);
        updateLeaderboard(fullStudentData);

        dom.loadMoreBtn.style.display = displayedCount < filteredData.length ? 'block' : 'none';
    }

    // --- PWA & NOTIFICATIONS ---
    function requestNotificationPermission() {
        if ('Notification' in window && Notification.permission !== 'granted') Notification.requestPermission();
    }

    function showDisengagementNotification(studentId) {
        if (Notification.permission === 'granted') {
            new Notification('Student Disengagement Alert', {
                body: `${studentId} has been flagged as 'At Risk'. Consider a suggested intervention.`,
                icon: './static/icons/icon-192.png'
            });
        }
    }

    function loadOfflineData() {
        const cachedData = localStorage.getItem('engagementData');
        if (cachedData) {
            fullStudentData = JSON.parse(cachedData);
            resetAndRender();
        }
    }

    // --- WEBSOCKET CONNECTION ---
    function connectWebSocket() {
        websocket = new WebSocket('ws://localhost:8000/ws/engagement-updates');
        websocket.onopen = () => updateStatus('Connected', 'bg-green-500');
        websocket.onmessage = (event) => {
            const newData = JSON.parse(event.data);
            const oldDataMap = new Map(fullStudentData.map(s => [s.student_id, s.engagement_pattern]));
            
            fullStudentData = newData;
            localStorage.setItem('engagementData', JSON.stringify(newData));
            
            newData.forEach(student => {
                const oldStatus = oldDataMap.get(student.student_id);
                if (student.engagement_pattern === 'At Risk of Disengagement' && oldStatus !== 'At Risk of Disengagement') {
                    showDisengagementNotification(student.student_id);
                }
            });

            addActivityToFeed(`Dashboard updated with new activity.`);
            filterAndRender();
        };
        websocket.onclose = () => {
            if (!document.body.textContent.includes('Displaying Uploaded Data')) {
                updateStatus('Disconnected', 'bg-red-500');
                setTimeout(connectWebSocket, 3000);
            }
        };
        websocket.onerror = (error) => {
            console.error('WebSocket error:', error);
            updateStatus('Error', 'bg-red-500');
        };
    }

    // --- UI RENDERING FUNCTIONS ---
    function renderStudentList(students) {
        dom.studentTableBody.innerHTML = '';
        dom.studentCardContainer.innerHTML = '';
        dom.noDataMessage.style.display = students.length === 0 ? 'block' : 'none';

        students.forEach(student => {
            // Desktop row
            dom.studentTableBody.innerHTML += `
                <tr class="border-b border-gray-700 hover:bg-gray-700/50">
                    <td class="py-3 px-4">
                        <div class="font-medium">${student.student_id}</div>
                        <div class="text-xs text-gray-400">${student.points} points</div>
                    </td>
                    <td class="py-3 px-4"><span class="badge" style="background-color:${getBadgeColor(student.badge)}; color: #fff;">${student.badge}</span></td>
                    <td class="py-3 px-4">
                        <div class="flex items-center">
                            <div class="w-full bg-gray-600 rounded-full h-2 mr-2"><div class="bg-cyan-500 h-2 rounded-full" style="width: ${student.engagement_score}%"></div></div>
                            <span class="text-xs font-bold">${student.engagement_score}%</span>
                        </div>
                    </td>
                    <td class="py-3 px-4 text-xs text-cyan-300">${student.ai_suggestion}</td>
                </tr>`;

            // Mobile card
            dom.studentCardContainer.innerHTML += `
                <div class="bg-gray-700/50 p-4 rounded-lg border border-gray-600">
                    <div class="flex justify-between items-start mb-2">
                        <div>
                            <p class="font-bold text-white">${student.student_id}</p>
                            <p class="text-xs text-gray-400">${student.points} points</p>
                        </div>
                        <span class="badge" style="background-color:${getBadgeColor(student.badge)}; color: #fff;">${student.badge}</span>
                    </div>
                    <p class="text-xs text-gray-400 mb-1">Suggestion: <span class="text-cyan-300">${student.ai_suggestion}</span></p>
                </div>`;
        });
    }

    function updateLeaderboard(students) {
        dom.leaderboard.innerHTML = '';
        students.slice(0, 3).forEach((s, index) => {
            const medal = ['🥇', '🥈', '🥉'][index];
            dom.leaderboard.innerHTML += `
                <div class="flex items-center justify-between text-sm">
                    <span class="font-medium">${medal} ${s.student_id}</span>
                    <span class="font-bold text-cyan-400">${s.points} pts</span>
                </div>`;
        });
    }
    
    function updateStatus(text, colorClass) {
        dom.statusIndicators.forEach(indicator => indicator.className = `w-3 h-3 rounded-full ${colorClass}`);
        dom.statusTexts.forEach(statusText => statusText.textContent = text);
    }
    
    function updateChart(students) {
        const ctx = document.getElementById('engagementChart').getContext('2d');
        const patternCounts = { 'Highly Engaged': 0, 'Moderately Engaged': 0, 'Passively Engaged': 0, 'At Risk of Disengagement': 0 };
        students.forEach(s => { if (patternCounts.hasOwnProperty(s.engagement_pattern)) patternCounts[s.engagement_pattern]++; });
        const chartData = {
            labels: Object.keys(patternCounts),
            datasets: [{
                data: Object.values(patternCounts),
                backgroundColor: ['rgba(45, 212, 191, 0.6)', 'rgba(59, 130, 246, 0.6)', 'rgba(251, 191, 36, 0.6)', 'rgba(239, 68, 68, 0.6)'],
                borderColor: ['#2dd4bf', '#3b82f6', '#fbbf24', '#ef4444'],
                borderWidth: 1
            }]
        };
        if (engagementChart) {
            engagementChart.data = chartData;
            engagementChart.update();
        } else {
            engagementChart = new Chart(ctx, { type: 'doughnut', data: chartData, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } } });
        }
    }
    
    function addActivityToFeed(message) {
        const firstChild = dom.liveFeed.firstChild;
        if (dom.liveFeed.children.length === 0 || (firstChild && firstChild.textContent.includes('Waiting for'))) dom.liveFeed.innerHTML = '';
        const feedItem = document.createElement('p');
        feedItem.className = 'text-sm text-gray-400 border-b border-gray-700 pb-2 animate-fade-in';
        feedItem.innerHTML = `<span class="font-semibold text-cyan-400">[${new Date().toLocaleTimeString()}]</span> ${message}`;
        dom.liveFeed.prepend(feedItem);
        if (dom.liveFeed.children.length > 5) dom.liveFeed.removeChild(dom.liveFeed.lastChild);
    }

    function populateFilterChips() {
        const filters = ['All', 'At Risk of Disengagement', 'Moderately Engaged', 'Highly Engaged'];
        const shortNames = {'All':'All', 'At Risk of Disengagement':'At Risk', 'Moderately Engaged':'Moderate', 'Highly Engaged':'High'};
        dom.filterChipContainers.forEach(c => {
            c.innerHTML = filters.map(f => `<button data-filter="${f === 'All' ? 'all' : f}" class="filter-chip ${f === 'All' ? 'active' : ''}">${shortNames[f]}</button>`).join('');
        });
    }

    function getBadgeColor(badge) {
        if (badge === "Engagement Pillar") return '#7c3aed';
        if (badge === "Active Contributor") return '#2563eb';
        if (badge === "Discussion Starter") return '#16a34a';
        return '#4b5563';
    }

    initialize();
});
document.addEventListener('DOMContentLoaded', () => {
    const loadingMessage = document.getElementById('loading-message');
    const analysisContent = document.getElementById('analysis-content');
    
    // Hide content until data is loaded
    analysisContent.style.display = 'none';

    // --- Chart.js Global Defaults ---
    Chart.defaults.color = '#9ca3af'; // gray-400
    Chart.defaults.borderColor = '#374151'; // gray-700

    // --- Data Fetching ---
    async function loadAnalysisData() {
        try {
            const response = await fetch('http://127.0.0.1:8000/api/forum-analysis');
            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.detail || 'Failed to load analysis data.');
            }
            const data = await response.json();
            
            // Data has loaded, show content
            loadingMessage.style.display = 'none';
            analysisContent.style.display = 'block';

            // Populate UI with data
            renderTopicCards(data.topics);
            renderTopicDistributionChart(data.topic_distribution);
            renderTopicTrendsChart(data.trend_data);

        } catch (error) {
            loadingMessage.innerHTML = `<p class="text-red-400">Error: ${error.message}</p>`;
            console.error('Analysis Error:', error);
        }
    }

    // --- UI Rendering Functions ---
    function renderTopicCards(topics) {
        const container = document.getElementById('topic-cards-container');
        container.innerHTML = ''; // Clear any existing content
        topics.forEach(topic => {
            const card = document.createElement('div');
            card.className = 'bg-gray-800/70 p-4 rounded-lg border border-gray-700';
            
            let keywordsHtml = topic.keywords.map(kw => 
                `<span class="bg-cyan-800/50 text-cyan-200 text-xs font-medium mr-2 px-2.5 py-0.5 rounded-full">${kw}</span>`
            ).join('');

            card.innerHTML = `
                <h4 class="font-bold text-white mb-3">${topic.id}</h4>
                <div class="flex flex-wrap gap-2">${keywordsHtml}</div>
            `;
            container.appendChild(card);
        });
    }

    function renderTopicDistributionChart(distData) {
        const ctx = document.getElementById('topic-distribution-chart').getContext('2d');
        new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: distData.labels,
                datasets: [{
                    label: 'Topic Distribution',
                    data: distData.data,
                    backgroundColor: ['#16a34a', '#0284c7', '#ca8a04', '#c026d3'],
                    borderColor: '#1f2937', // gray-800
                    borderWidth: 3
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'bottom',
                    }
                }
            }
        });
    }

    function renderTopicTrendsChart(trendData) {
        const ctx = document.getElementById('topic-trends-chart').getContext('2d');
        const colors = ['#16a34a', '#0284c7', '#ca8a04', '#c026d3'];
        const datasets = trendData.series.map((series, index) => ({
            label: series.name,
            data: series.data,
            borderColor: colors[index],
            tension: 0.1,
            fill: false
        }));

        new Chart(ctx, {
            type: 'line',
            data: {
                labels: trendData.dates,
                datasets: datasets
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: {
                        beginAtZero: true,
                        title: { display: true, text: 'Number of Posts' }
                    }
                },
                plugins: {
                    legend: {
                        position: 'bottom',
                    }
                }
            }
        });
    }

    // --- Start the process ---
    loadAnalysisData();
});
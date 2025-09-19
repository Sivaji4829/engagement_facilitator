document.addEventListener('DOMContentLoaded', () => {
    const studentListContainer = document.getElementById('student-list');
    const profileViewContainer = document.getElementById('profile-view');
    let studentData = [];
    let engagementChart = null;

    // --- Chart.js Global Defaults ---
    Chart.defaults.color = '#9ca3af';
    Chart.defaults.borderColor = '#374151';

    // --- Data Fetching ---
    async function loadStudentData() {
        try {
            const response = await fetch('http://127.0.0.1:8000/api/engagement-report');
            if (!response.ok) {
                throw new Error('Failed to load student data.');
            }
            studentData = await response.json();
            renderStudentList(studentData);
        } catch (error) {
            studentListContainer.innerHTML = `<p class="text-red-400">${error.message}</p>`;
            console.error(error);
        }
    }

    // --- UI Rendering ---
    function renderStudentList(students) {
        studentListContainer.innerHTML = ''; // Clear loading message
        if (!students || students.length === 0) {
            studentListContainer.innerHTML = '<p class="text-gray-500">No students found.</p>';
            return;
        }

        students.forEach(student => {
            const studentCard = document.createElement('div');
            studentCard.className = 'p-3 rounded-lg bg-gray-800 hover:bg-cyan-900/50 border border-gray-700 cursor-pointer transition-colors';
            studentCard.dataset.studentId = student.student_id;

            const scoreColor = student.engagement_score > 70 ? 'text-green-400' : student.engagement_score > 40 ? 'text-yellow-400' : 'text-red-400';

            studentCard.innerHTML = `
                <div class="flex justify-between items-center">
                    <span class="font-bold text-white">${student.student_id}</span>
                    <span class="text-sm font-semibold ${scoreColor}">${student.engagement_score}%</span>
                </div>
                <p class="text-xs text-gray-400">${student.badge}</p>
            `;
            
            studentCard.addEventListener('click', () => {
                // Highlight the selected student
                document.querySelectorAll('#student-list > div').forEach(div => div.classList.remove('bg-cyan-800'));
                studentCard.classList.add('bg-cyan-800');
                displayStudentProfile(student.student_id);
            });

            studentListContainer.appendChild(studentCard);
        });
    }

    function displayStudentProfile(studentId) {
        const student = studentData.find(s => s.student_id === studentId);
        if (!student) return;

        profileViewContainer.innerHTML = `
            <div class="bg-gray-800/50 p-6 rounded-lg border border-gray-700 h-full w-full">
                <div class="flex items-start justify-between mb-6">
                    <div>
                        <h3 class="text-3xl font-bold text-white">${student.student_id}</h3>
                        <p class="text-cyan-400 font-semibold">${student.badge}</p>
                    </div>
                    <div class="text-right">
                        <p class="text-gray-400 text-sm">Total Points</p>
                        <p class="text-2xl font-bold text-white">${student.points}</p>
                    </div>
                </div>

                <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6 text-center">
                    <div class="bg-gray-900/50 p-3 rounded-lg">
                        <p class="text-sm text-gray-400">Engagement</p>
                        <p class="text-xl font-bold text-white">${student.engagement_score}%</p>
                    </div>
                    <div class="bg-gray-900/50 p-3 rounded-lg">
                        <p class="text-sm text-gray-400">Posts</p>
                        <p class="text-xl font-bold text-white">${student.post_count}</p>
                    </div>
                    <div class="bg-gray-900/50 p-3 rounded-lg col-span-2">
                        <p class="text-sm text-gray-400">AI Status</p>
                        <p class="text-lg font-bold text-white">${student.engagement_pattern}</p>
                    </div>
                </div>
                
                <div class="bg-gray-900/50 p-4 rounded-lg mb-6">
                     <p class="text-sm text-gray-400">AI Intervention Suggestion:</p>
                     <p class="text-cyan-300">${student.ai_suggestion}</p>
                </div>

                <div>
                    <h4 class="text-lg font-semibold text-white mb-2">Recent Posts</h4>
                    <div id="post-list" class="space-y-3 h-64 overflow-y-auto pr-2">
                        </div>
                </div>
            </div>
        `;
        
        const postListContainer = document.getElementById('post-list');
        if (student.posts && student.posts.length > 0) {
            student.posts.forEach(post => {
                const postEl = document.createElement('div');
                postEl.className = 'p-3 bg-gray-900/50 rounded-md text-sm';
                postEl.innerHTML = `<p class="text-gray-300">${post.content}</p>`;
                postListContainer.appendChild(postEl);
            });
        } else {
            postListContainer.innerHTML = '<p class="text-gray-500">No posts found for this student.</p>';
        }
    }

    // --- Initial Load ---
    loadStudentData();
});
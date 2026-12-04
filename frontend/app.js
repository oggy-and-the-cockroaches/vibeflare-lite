/* Shipcheck + Sentinel Web Application Frontend */

const API_BASE = '/api';

// State
let currentProjectId = null;
let currentScanId = null;
let currentScanProjectId = null;
let scanInterval = null;
let runtimeRefreshInterval = null;
let currentSection = 'dashboard';

// Backend Connection State
let isBackendOnline = false;
let backendHealthInterval = null;

// DOM helpers
function $(id) {
    return document.getElementById(id);
}

function showSection(sectionName) {
    currentSection = sectionName;
    if (sectionName !== 'runtime' && runtimeRefreshInterval) {
        clearInterval(runtimeRefreshInterval);
        runtimeRefreshInterval = null;
    }
    const sections = document.querySelectorAll('.section');
    sections.forEach(section => {
        section.classList.remove('active');
        section.style.display = 'none';
    });

    const targetSection = $(sectionName + '-section');
    if (targetSection) {
        targetSection.classList.add('active');
        targetSection.style.display = 'block';
    }

    // Update nav tabs
    document.querySelectorAll('.nav-tab').forEach(tab => {
        tab.classList.remove('active');
        if (tab.dataset.section === sectionName) {
            tab.classList.add('active');
        }
    });

    // Load section data
    loadSectionData(sectionName);
}

function loadSectionData(sectionName) {
    switch (sectionName) {
        case 'dashboard':
            loadDashboard();
            break;
        case 'projects':
            loadProjects();
            break;
        case 'scan':
            break;
        case 'findings':
            loadFindings();
            break;
        case 'sandbox':
            loadSandboxStatus();
            break;
        case 'runtime':
            loadRuntimeDashboard();
            startRuntimeAutoRefresh();
            break;
        case 'sentinel':
            loadSentinelStatus();
            break;
        case 'reports':
            loadReportPreview();
            break;
        case 'history':
            loadHistory();
            break;
    }
}

// Toast Notifications
function showToast(message, type = 'info', duration = 3500) {
    const container = $('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transition = 'opacity 0.2s ease';
        setTimeout(() => toast.remove(), 220);
    }, duration);
}

// Offline Interactive Demo Data (used when FastAPI backend is offline)
const DEMO_OFFLINE_PROJECT_ID = 'demo-offline-ecommerce';
const DEMO_OFFLINE_SCAN_ID = 'demo-offline-scan-001';
const DEMO_OFFLINE_DATA = {
    project: {
        id: DEMO_OFFLINE_PROJECT_ID,
        name: 'E-Commerce Web API (Demo)',
        created_at: new Date().toISOString(),
        last_scan_at: new Date().toISOString(),
        security_score: 48,
        privacy_score: 65,
        production_readiness_score: 54,
        reliability_score: 72,
        project_context: {
            languages: ['Python', 'HTML/JS'],
            frameworks: ['Flask', 'SQLite'],
            databases: ['SQLite']
        }
    },
    findings: [
        {
            id: 'demo-f-1',
            category: 'security',
            severity: 'critical',
            status: 'open',
            title: 'SQL Injection in User Search Query',
            description: 'User-controlled query parameter is interpolated directly into a raw SQLite query string.',
            file_path: 'app.py',
            line_number: 42,
            evidence: 'cursor.execute(f"SELECT * FROM users WHERE username = \'{query}\'")',
            recommendation: 'Use parameterized SQLite queries with ? placeholders.',
            suggested_fix: 'cursor.execute("SELECT * FROM users WHERE username = ?", (query,))'
        },
        {
            id: 'demo-f-2',
            category: 'security',
            severity: 'critical',
            status: 'open',
            title: 'Hardcoded JWT Signing Secret',
            description: 'A static secret key is hardcoded in source control, allowing token forgery.',
            file_path: 'app.py',
            line_number: 12,
            evidence: 'APP_SECRET = "super-secret-dev-key-12345"',
            recommendation: 'Load secrets from environment variables at runtime.',
            suggested_fix: 'APP_SECRET = os.environ["APP_SECRET"]'
        },
        {
            id: 'demo-f-3',
            category: 'security',
            severity: 'high',
            status: 'open',
            title: 'Reflected Cross-Site Scripting (XSS) in Dashboard',
            description: 'Untrusted query parameter is rendered directly into HTML without escaping.',
            file_path: 'dashboard.html',
            line_number: 29,
            evidence: 'document.getElementById("greeting").innerHTML = "Hello " + name;',
            recommendation: 'Use textContent or HTML entity escaping before inserting into the DOM.',
            suggested_fix: 'document.getElementById("greeting").textContent = "Hello " + name;'
        },
        {
            id: 'demo-f-4',
            category: 'privacy',
            severity: 'high',
            status: 'open',
            title: 'Sensitive PII Logged in Plaintext',
            description: 'Customer email addresses and payment tokens are written to application logs.',
            file_path: 'app.py',
            line_number: 87,
            evidence: 'logger.info(f"Checkout for {user.email} card={card_last4}")',
            recommendation: 'Redact or hash PII fields before emitting structured logs.',
            suggested_fix: 'logger.info("Checkout initiated", extra={"user_id": user.id})'
        },
        {
            id: 'demo-f-5',
            category: 'production',
            severity: 'medium',
            status: 'acknowledged',
            title: 'Flask Debug Mode Enabled in Entrypoint',
            description: 'Running with debug=True exposes the interactive Werkzeug debugger.',
            file_path: 'app.py',
            line_number: 145,
            evidence: 'app.run(host="0.0.0.0", port=5000, debug=True)',
            recommendation: 'Disable debug mode and serve behind a production WSGI/ASGI server.',
            suggested_fix: 'app.run(host="127.0.0.1", port=5000, debug=False)'
        },
        {
            id: 'demo-f-6',
            category: 'reliability',
            severity: 'low',
            status: 'open',
            title: 'Missing Timeout on Outbound HTTP Request',
            description: 'Outbound requests without a timeout can hang worker threads indefinitely.',
            file_path: 'app.py',
            line_number: 110,
            evidence: 'resp = requests.post(webhook_url, json=payload)',
            recommendation: 'Always specify an explicit timeout=(3, 10) on outbound HTTP calls.',
            suggested_fix: 'resp = requests.post(webhook_url, json=payload, timeout=(3, 10))'
        }
    ]
};

// Initialize
document.addEventListener('DOMContentLoaded', function() {
    // Setup nav tabs
    document.querySelectorAll('.nav-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            showSection(tab.dataset.section);
        });
    });

    // Dashboard shortcuts
    document.querySelectorAll('.dashboard-action[data-section]').forEach(button => {
        button.addEventListener('click', () => showSection(button.dataset.section));
    });
    const dashboardScan = $('dashboard-scan-btn');
    if (dashboardScan) {
        dashboardScan.addEventListener('click', () => {
            if (currentProjectId) {
                startScan(currentProjectId);
            } else {
                showSection('projects');
            }
        });
    }

    const retryBtn = $('retry-backend-btn');
    if (retryBtn) {
        retryBtn.addEventListener('click', async () => {
            retryBtn.disabled = true;
            retryBtn.textContent = 'Checking...';
            const ok = await checkBackendHealth();
            retryBtn.disabled = false;
            retryBtn.textContent = 'Retry Connection';
            showToast(ok ? 'Connected to FastAPI backend!' : 'Backend is still offline. Running in Interactive Demo Mode.', ok ? 'success' : 'warning');
        });
    }

    // Setup features
    setupUpload();
    setupDataClear();
    setupFilters();
    setupSandbox();
    setupRuntimeScan();
    setupSentinel();
    setupReports();
    setupSettings();

    // Check status
    checkGemmaStatus();
    checkSentinelStatus();

    // Initial backend health check & ongoing heartbeat
    checkBackendHealth();
    backendHealthInterval = setInterval(checkBackendHealth, 4000);

    // Load initial data
    loadProjects();
    loadDashboard();
});

// Backend Health
async function checkBackendHealth() {
    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 2000);
        const res = await fetch(`${API_BASE}/health`, { signal: controller.signal });
        clearTimeout(timeoutId);

        if (res.ok) {
            setBackendStatus(true);
            return true;
        }
    } catch (e) {
        // Backend offline / connecting
    }
    setBackendStatus(false);
    return false;
}

function setBackendStatus(online) {
    const wasOffline = !isBackendOnline;
    isBackendOnline = online;

    const badge = $('backend-status-badge');
    const badgeText = $('backend-status-text');
    const offlineBanner = $('offline-banner');

    if (badge && badgeText) {
        if (online) {
            badge.className = 'hindsight-badge connected';
            badgeText.textContent = 'Backend: Online';
        } else {
            badge.className = 'hindsight-badge offline';
            badgeText.textContent = 'Backend: Offline (Demo)';
        }
    }

    if (offlineBanner) {
        offlineBanner.style.display = online ? 'none' : 'flex';
    }

    if (wasOffline && online) {
        if (currentProjectId === DEMO_OFFLINE_PROJECT_ID) {
            currentProjectId = null;
            currentScanId = null;
        }
        loadDashboard();
        loadProjects();
    } else if (!online && !currentProjectId) {
        currentProjectId = DEMO_OFFLINE_PROJECT_ID;
        currentScanId = DEMO_OFFLINE_SCAN_ID;
        loadDashboard();
        loadProjects();
    }
}

// Dashboard
function renderDashboardData(data) {
    const project = data.project || {};
    $('score-security').textContent = project.security_score ?? '--';
    $('score-privacy').textContent = project.privacy_score ?? '--';
    $('score-production').textContent = project.production_readiness_score ?? '--';
    $('score-reliability').textContent = project.reliability_score ?? '--';

    const bySeverity = data.latest_scan?.summary?.by_severity || {};
    $('count-critical').textContent = bySeverity.critical ?? 0;
    $('count-high').textContent = bySeverity.high ?? 0;
    $('count-medium').textContent = bySeverity.medium ?? 0;
    $('count-low').textContent = bySeverity.low ?? 0;
    $('count-info').textContent = bySeverity.info ?? 0;

    const runtime = data.runtime_summary || {};
    $('runtime-sentinel').textContent = data.sentinel?.enabled ? 'Active' : 'Not Enabled';
    $('runtime-events').textContent = runtime.total_events ?? 0;
    $('runtime-blocked').textContent = runtime.blocked ?? 0;
    $('runtime-suspicious').textContent = runtime.suspicious ?? 0;

    $('project-name').textContent = project.name || '--';
    const tech = project.project_context || {};
    const techStack = [
        ...(tech.languages || []),
        ...(tech.frameworks || []),
        ...(tech.databases || [])
    ].slice(0, 5).join(', ');
    $('project-tech').textContent = techStack || 'Detected upon scan';
    $('project-last-scan').textContent = project.last_scan_at ? new Date(project.last_scan_at).toLocaleString() : 'Never';
    $('project-total-scans').textContent = Array.isArray(data.scan_history) ? data.scan_history.length : 0;
}

function getOfflineDashboardPayload() {
    const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
    DEMO_OFFLINE_DATA.findings.forEach(f => {
        counts[f.severity] = (counts[f.severity] || 0) + 1;
    });
    return {
        project: DEMO_OFFLINE_DATA.project,
        latest_scan: {
            id: DEMO_OFFLINE_SCAN_ID,
            summary: { total_findings: DEMO_OFFLINE_DATA.findings.length, by_severity: counts }
        },
        runtime_summary: { total_events: 14, blocked: 9, suspicious: 5 },
        sentinel: { enabled: true },
        scan_history: [{ id: DEMO_OFFLINE_SCAN_ID, created_at: new Date().toISOString(), status: 'completed' }]
    };
}

async function loadDashboard() {
    if (!isBackendOnline && (currentProjectId === DEMO_OFFLINE_PROJECT_ID || !currentProjectId)) {
        currentProjectId = DEMO_OFFLINE_PROJECT_ID;
        currentScanId = DEMO_OFFLINE_SCAN_ID;
        renderDashboardData(getOfflineDashboardPayload());
        return;
    }

    if (!currentProjectId) {
        try {
            const response = await fetch(`${API_BASE}/projects`);
            if (response.ok) {
                const projects = await response.json();
                if (projects.length > 0) {
                    currentProjectId = projects[0].id;
                } else {
                    clearDashboard();
                    return;
                }
            } else {
                clearDashboard();
                return;
            }
        } catch (e) {
            renderDashboardData(getOfflineDashboardPayload());
            return;
        }
    }

    const requestedProjectId = currentProjectId;
    try {
        const response = await fetch(`${API_BASE}/projects/${requestedProjectId}/dashboard`);
        if (!response.ok) {
            clearDashboard();
            return;
        }
        const data = await response.json();
        if (requestedProjectId !== currentProjectId) return;
        renderDashboardData(data);
    } catch (e) {
        if (!isBackendOnline) {
            renderDashboardData(getOfflineDashboardPayload());
        } else {
            clearDashboard();
        }
    }
}

function clearDashboard() {
    const values = {
        'score-security': '--', 'score-privacy': '--', 'score-production': '--', 'score-reliability': '--',
        'count-critical': '0', 'count-high': '0', 'count-medium': '0', 'count-low': '0', 'count-info': '0',
        'runtime-sentinel': 'Not Enabled', 'runtime-events': '0', 'runtime-blocked': '0', 'runtime-suspicious': '0',
        'project-name': 'No project selected', 'project-tech': '--', 'project-last-scan': 'Never', 'project-total-scans': '0'
    };
    Object.entries(values).forEach(([id, value]) => { if ($(id)) $(id).textContent = value; });
}

// Projects
async function loadProjects() {
    const container = $('projects-list');
    if (!container) return;

    if (!isBackendOnline) {
        renderProjectsList([DEMO_OFFLINE_DATA.project]);
        return;
    }

    container.innerHTML = '<div class="loading"><div class="spinner"></div>Loading projects...</div>';

    try {
        const response = await fetch(`${API_BASE}/projects`);
        if (!response.ok) throw new Error('API request failed');
        const projects = await response.json();

        if (projects.length === 0) {
            container.innerHTML = '<div class="empty-state">No projects yet. Upload a project ZIP, import a local folder, or click <strong>Load Sample Project</strong>.</div>';
            return;
        }

        if (!currentProjectId && projects.length > 0) {
            currentProjectId = projects[0].id;
            loadDashboard();
        }

        renderProjectsList(projects);
    } catch (error) {
        renderProjectsList([DEMO_OFFLINE_DATA.project]);
    }
}

function renderProjectsList(projects) {
    const container = $('projects-list');
    if (!container) return;
    container.innerHTML = projects.map(p => `
        <div class="project-item ${p.id === currentProjectId ? 'selected-project' : ''}" onclick="selectProject('${p.id}')">
            <div class="project-info">
                <div class="project-name">${escapeHtml(p.name)}</div>
                <div class="project-meta">${new Date(p.created_at).toLocaleString()}</div>
                ${renderTechBadges(p.project_context)}
            </div>
            <div class="project-actions" style="display: flex; gap: 0.45rem; flex-wrap: wrap;">
                <button class="btn btn-sm btn-primary" onclick="startScan('${p.id}'); event.stopPropagation()">Scan Now</button>
                <button class="btn btn-sm btn-secondary" title="Download Project ZIP" onclick="downloadProjectZip('${p.id}'); event.stopPropagation()">⬇️</button>
                <button class="btn btn-sm btn-danger-outline" title="Delete Project" onclick="deleteProject('${p.id}', '${escapeHtml(p.name)}'); event.stopPropagation()">🗑️</button>
            </div>
        </div>
    `).join('');
}

function downloadProjectZip(projectId) {
    if (!isBackendOnline || projectId === DEMO_OFFLINE_PROJECT_ID) {
        showToast('Project ZIP download requires an active local backend.', 'warning');
        return;
    }
    window.open(`${API_BASE}/projects/${projectId}/download`, '_blank');
}

async function deleteProject(projectId, projectName) {
    if (!isBackendOnline || projectId === DEMO_OFFLINE_PROJECT_ID) {
        showToast('Cannot delete the built-in offline demo project.', 'warning');
        return;
    }
    if (!confirm(`Delete project "${projectName}" and all its scans?`)) return;
    try {
        const res = await fetch(`${API_BASE}/projects/${projectId}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Delete failed');
        if (currentProjectId === projectId) {
            currentProjectId = null;
            currentScanId = null;
            clearDashboard();
        }
        showToast(`Deleted "${projectName}"`, 'success');
        await loadProjects();
        await loadDashboard();
    } catch (e) {
        showToast(`Failed to delete project: ${e.message}`, 'error');
    }
}

function renderTechBadges(context) {
    const safeContext = context || {};
    const techs = [
        ...(safeContext.languages || []),
        ...(safeContext.frameworks || []),
        ...(safeContext.databases || []),
        ...(safeContext.deployment || [])
    ];
    if (techs.length === 0) return '<div class="project-tech"><span class="tech-badge">New</span></div>';
    return `<div class="project-tech">${techs.slice(0, 5).map(t => `<span class="tech-badge">${escapeHtml(t)}</span>`).join('')}${techs.length > 5 ? `<span class="tech-badge">+${techs.length - 5}</span>` : ''}</div>`;
}

// Upload & Local Folder Import
function setupUpload() {
    const uploadArea = $('upload-area');
    const fileInput = $('zip-upload');
    const importLocalBtn = $('import-local-btn');

    if (importLocalBtn) {
        importLocalBtn.addEventListener('click', importLocalFolder);
    }

    if (!uploadArea || !fileInput) return;

    uploadArea.addEventListener('click', () => fileInput.click());

    uploadArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadArea.classList.add('drag-over');
    });

    uploadArea.addEventListener('dragleave', () => {
        uploadArea.classList.remove('drag-over');
    });

    uploadArea.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadArea.classList.remove('drag-over');
        if (e.dataTransfer.files.length > 0) {
            handleFileUpload(e.dataTransfer.files[0]);
        }
    });

    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            handleFileUpload(e.target.files[0]);
        }
    });
}

async function importLocalFolder() {
    const input = $('local-folder-path');
    const btn = $('import-local-btn');
    const path = input ? input.value.trim() : '';
    if (!path) {
        showToast('Please enter a local folder path.', 'warning');
        return;
    }
    if (!isBackendOnline) {
        showToast('Start the FastAPI backend to import and scan local folders.', 'warning');
        return;
    }
    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Importing...';
    }
    try {
        const res = await fetch(`${API_BASE}/projects/import-local`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Import failed');
        currentProjectId = data.id;
        if (input) input.value = '';
        showToast(`Imported ${data.files_imported} files from ${data.name}`, 'success');
        await loadProjects();
        await startScan(data.id);
    } catch (e) {
        showToast(`Import error: ${e.message}`, 'error');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = '📁 Import & Scan Folder';
        }
    }
}

async function handleFileUpload(file) {
    if (!file.name.endsWith('.zip')) {
        showToast('Please upload a ZIP file.', 'warning');
        return;
    }

    const formData = new FormData();
    formData.append('file', file);

    const projectName = file.name.replace('.zip', '');
    showSection('scan');
    updateScanProgress('Creating project...', 0);

    try {
        const createResp = await fetch(`${API_BASE}/projects`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: projectName })
        });
        const project = await createResp.json();
        currentProjectId = project.id;

        updateScanProgress('Uploading project...', 10);

        const uploadResp = await fetch(`${API_BASE}/projects/${project.id}/upload`, {
            method: 'POST',
            body: formData
        });

        if (!uploadResp.ok) {
            const error = await uploadResp.json();
            throw new Error(error.detail || 'Upload failed');
        }

        const uploadResult = await uploadResp.json();
        currentProjectId = uploadResult.project_id;

        updateScanProgress('Project uploaded! Starting scan...', 15);
        await startScan(currentProjectId);

    } catch (error) {
        console.error('Upload error:', error);
        updateScanProgress(`Error: ${error.message}`, 'failed');
    }
}

// Scan
function resetScanUI(message = 'Initializing...') {
    clearInterval(scanInterval);
    currentScanId = null;

    const badge = $('scan-status-badge');
    if (badge) {
        badge.textContent = 'Queued';
        badge.className = 'scan-status-badge queued';
    }

    const progressFill = $('progress-fill');
    if (progressFill) {
        progressFill.style.width = '0%';
    }

    const progressMessage = $('progress-message');
    if (progressMessage) {
        progressMessage.textContent = message;
    }

    const steps = document.querySelectorAll('.step');
    steps.forEach(step => step.classList.remove('active', 'completed'));
}

async function startScan(projectId) {
    clearInterval(scanInterval);
    currentProjectId = projectId;
    resetScanUI('Scan queued...');

    try {
        const response = await fetch(`${API_BASE}/scans`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ project_id: projectId })
        });

        if (!response.ok) {
            const errorBody = await response.json().catch(() => ({}));
            throw new Error(errorBody.detail || 'Scan start failed');
        }

        const scan = await response.json();
        currentScanId = scan.id;
        currentScanProjectId = projectId;

        showSection('scan');
        const badge = $('scan-status-badge');
        if (badge) {
            badge.textContent = 'Queued';
            badge.className = 'scan-status-badge queued';
        }
        const progressMessage = $('progress-message');
        if (progressMessage) {
            progressMessage.textContent = 'Scan queued...';
        }

        clearInterval(scanInterval);
        scanInterval = setInterval(() => pollScanStatus(), 1200);

    } catch (error) {
        updateScanProgress(`Failed to start scan: ${error.message}`, 'failed');
    }
}

async function pollScanStatus() {
    if (!currentScanId) return;
    const polledScanId = currentScanId;
    const polledProjectId = currentScanProjectId;

    try {
        const response = await fetch(`${API_BASE}/scans/${polledScanId}/status`);
        const status = await response.json();
        if (polledScanId !== currentScanId || polledProjectId !== currentProjectId) return;

        $('scan-status-badge').textContent = status.status.charAt(0).toUpperCase() + status.status.slice(1);
        $('scan-status-badge').className = `scan-status-badge ${status.status}`;

        if (status.progress !== undefined) {
            $('progress-fill').style.width = `${status.progress}%`;
        }

        if (status.message) {
            $('progress-message').textContent = status.message;
        }

        updateScanSteps(status.progress);

        if (status.status === 'completed' || status.status === 'failed' || status.status === 'partial') {
            clearInterval(scanInterval);
            if (status.status === 'completed' || status.status === 'partial') {
                $('scan-status-badge').textContent = 'Completed';
                $('scan-status-badge').className = 'scan-status-badge completed';
                setTimeout(() => {
                    if (polledScanId !== currentScanId || polledProjectId !== currentProjectId) return;
                    showSection('findings');
                    loadFindings();
                }, 500);
            } else {
                updateScanProgress(status.error || 'Scan failed', 'failed');
                currentScanId = null;
            }
        }
    } catch (error) {
        console.error('Status poll error:', error);
    }
}

function updateScanProgress(message, progress) {
    const progressMessage = $('progress-message');
    if (progressMessage) {
        progressMessage.textContent = message;
    }

    const progressFill = $('progress-fill');
    if (progressFill && typeof progress === 'number') {
        progressFill.style.width = `${Math.max(0, Math.min(progress, 100))}%`;
    }

    const badge = $('scan-status-badge');
    if (badge) {
        if (progress === 'failed') {
            badge.textContent = 'Failed';
            badge.className = 'scan-status-badge failed';
        } else if (progress === 'running') {
            badge.textContent = 'Running';
            badge.className = 'scan-status-badge running';
        }
    }
}

function updateScanSteps(progress) {
    const steps = document.querySelectorAll('.step');
    const safeProgress = Number.isFinite(progress) ? Math.max(0, Math.min(progress, 100)) : 0;

    steps.forEach((step, index) => {
        step.classList.remove('active', 'completed');
        const stepProgress = ((index + 1) / 10) * 100;
        if (safeProgress >= stepProgress) {
            step.classList.add('completed');
        } else if (safeProgress > 0) {
            step.classList.add('active');
        }
    });
}

// Findings
async function loadFindings() {
    const category = $('filter-category') ? $('filter-category').value : 'all';
    const severity = $('filter-severity') ? $('filter-severity').value : 'all';
    const statusFilter = $('filter-status') ? $('filter-status').value : 'all';
    const searchQuery = $('filter-search') ? $('filter-search').value.trim().toLowerCase() : '';
    const container = $('findings-list');
    const countBadge = $('findings-count-badge');

    if (!currentProjectId) {
        if (container) container.innerHTML = '<div class="empty-state">Select a project to view findings.</div>';
        if (countBadge) countBadge.textContent = '0 findings';
        return;
    }

    let allFindings = [];

    if (!isBackendOnline || currentProjectId === DEMO_OFFLINE_PROJECT_ID) {
        allFindings = DEMO_OFFLINE_DATA.findings;
    } else {
        const requestedProjectId = currentProjectId;
        if (!currentScanId || currentScanProjectId !== requestedProjectId) {
            try {
                const response = await fetch(`${API_BASE}/projects/${requestedProjectId}/dashboard`);
                const data = await response.json();
                if (requestedProjectId !== currentProjectId) return;
                if (data.latest_scan) {
                    currentScanId = data.latest_scan.id;
                    currentScanProjectId = requestedProjectId;
                } else {
                    if (container) container.innerHTML = '<div class="empty-state">No scans recorded for this project yet. Click "Run a scan" to begin.</div>';
                    if (countBadge) countBadge.textContent = '0 findings';
                    return;
                }
            } catch (e) {
                if (container) container.innerHTML = '<div class="empty-state error">Failed to retrieve scan data.</div>';
                return;
            }
        }

        const requestedScanId = currentScanId;
        try {
            const response = await fetch(`${API_BASE}/reports/scan/${requestedScanId}`);
            const report = await response.json();
            if (requestedProjectId !== currentProjectId || requestedScanId !== currentScanId) return;
            allFindings = report.findings || [];
        } catch (error) {
            if (container) container.innerHTML = '<div class="empty-state error">Error loading findings report.</div>';
            return;
        }
    }

    let findings = allFindings;
    if (category !== 'all') {
        findings = findings.filter(f => f.category === category);
    }
    if (severity !== 'all') {
        findings = findings.filter(f => f.severity === severity);
    }
    if (statusFilter !== 'all') {
        findings = findings.filter(f => (f.status || 'open') === statusFilter);
    }
    if (searchQuery) {
        findings = findings.filter(f => {
            const haystack = `${f.title || ''} ${f.description || ''} ${f.file_path || ''} ${f.evidence || ''}`.toLowerCase();
            return haystack.includes(searchQuery);
        });
    }

    if (countBadge) {
        countBadge.textContent = `${findings.length} of ${allFindings.length} findings`;
    }

    renderFindings(findings);
}

function renderFindings(findings) {
    const container = $('findings-list');
    if (!container) return;

    if (findings.length === 0) {
        container.innerHTML = '<div class="empty-state success">✓ No findings matching current filters!</div>';
        return;
    }

    // Group by category
    const byCategory = {};
    findings.forEach(f => {
        if (!byCategory[f.category]) byCategory[f.category] = [];
        byCategory[f.category].push(f);
    });

    let html = '';
    Object.keys(byCategory).forEach(category => {
        const catFindings = byCategory[category];
        html += `<div class="category-section" style="margin-bottom: 2rem;">`;
        html += `<h3 style="text-transform: capitalize; margin-bottom: 1rem; color: var(--text-primary);">${category} (${catFindings.length})</h3>`;
        html += catFindings.map(f => {
            const fStatus = f.status || 'open';
            const isAcknowledged = fStatus === 'acknowledged';
            const isFixed = fStatus === 'fixed';
            return `
            <div class="finding-card" id="card-finding-${f.id}">
                <div class="finding-header">
                    <div class="finding-title">${escapeHtml(f.title)}</div>
                    <div class="finding-badges">
                        <span class="badge status-${escapeHtml(fStatus)}">${escapeHtml(fStatus)}</span>
                        <span class="badge ${f.severity}">${f.severity}</span>
                        <span class="badge category">${f.category}</span>
                    </div>
                </div>
                ${f.description ? `<p class="finding-description">${escapeHtml(f.description)}</p>` : ''}
                ${f.file_path ? `<div class="finding-location">📁 ${escapeHtml(f.file_path)}${f.line_number ? `:${f.line_number}` : ''}</div>` : ''}
                ${f.evidence ? `<pre class="finding-evidence"><code>${escapeHtml(f.evidence)}</code></pre>` : ''}
                ${f.recommendation ? `<div class="finding-recommendation">💡 <strong>Remediation Guidance:</strong> ${escapeHtml(f.recommendation)}</div>` : ''}
                
                <div class="finding-actions">
                    <button class="btn btn-sm btn-primary" id="btn-fix-${f.id}" onclick="toggleAiFix('${f.id}')">✨ Suggest AI Fix</button>
                    <button class="btn btn-sm btn-secondary" ${isAcknowledged || isFixed ? 'disabled' : ''} onclick="acknowledgeFinding('${f.id}')">${isFixed ? '✓ Fixed' : isAcknowledged ? '✓ Acknowledged' : 'Acknowledge'}</button>
                </div>

                <!-- AI Fix Drawer -->
                <div id="ai-fix-container-${f.id}" class="ai-fix-container" style="display: none;"></div>
            </div>
        `}).join('');
        html += `</div>`;
    });

    container.innerHTML = html;
}

// AI Fix Suggestion
async function toggleAiFix(findingId) {
    const container = $(`ai-fix-container-${findingId}`);
    const btn = $(`btn-fix-${findingId}`);
    if (!container) return;

    if (container.style.display === 'block') {
        container.style.display = 'none';
        if (btn) btn.textContent = '✨ Suggest AI Fix';
        return;
    }

    container.style.display = 'block';
    container.innerHTML = '<div class="loading" style="padding: 1.5rem;"><div class="spinner"></div>Generating intelligent AI fix suggestion...</div>';
    if (btn) btn.textContent = '✕ Hide Fix';

    if (!isBackendOnline || currentProjectId === DEMO_OFFLINE_PROJECT_ID) {
        const demoFinding = DEMO_OFFLINE_DATA.findings.find(f => f.id === findingId);
        if (demoFinding) {
            renderAiFixContent(findingId, {
                model: 'Gemma 4 (Offline Demo)',
                summary: demoFinding.description,
                suggested_fix: demoFinding.suggested_fix || demoFinding.recommendation,
                expected_security_effect: 'Eliminates the detected vulnerability vector while preserving application behavior.'
            });
            return;
        }
    }

    try {
        const response = await fetch(`${API_BASE}/fixes/${findingId}/ai-suggest`);
        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.detail || 'Could not generate AI fix.');
        }

        const data = await response.json();
        renderAiFixContent(findingId, data);

    } catch (e) {
        container.innerHTML = `<div class="empty-state error" style="padding: 1rem; margin-top: 0.75rem;">Failed to fetch AI fix: ${escapeHtml(e.message)}</div>`;
    }
}

function renderAiFixContent(findingId, data) {
    const container = $(`ai-fix-container-${findingId}`);
    if (!container) return;

    const fixCode = data.suggested_fix || data.recommendation || '';

    container.innerHTML = `
        <div class="ai-fix-card" style="margin-top: 1rem; padding: 1.25rem; background: rgba(99, 102, 241, 0.08); border: 1px solid rgba(99, 102, 241, 0.25); border-radius: var(--radius);">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.75rem;">
                <h4 style="color: #ffffff; margin: 0; font-size: 0.92rem; display: flex; align-items: center; gap: 0.5rem;">
                    <span>🤖 AI Fix Recommendation</span>
                    <span class="tech-badge" style="background: rgba(45, 212, 191, 0.15); color: #2dd4bf; border-color: rgba(45, 212, 191, 0.3);">${escapeHtml(data.model || 'Gemma 4')}</span>
                </h4>
                <button class="text-button" onclick="toggleAiFix('${findingId}')" style="font-size: 0.75rem;">✕ Close</button>
            </div>

            <div style="margin-bottom: 0.75rem; font-size: 0.85rem; color: var(--text-secondary); line-height: 1.5;">
                <p style="margin: 0 0 0.5rem 0;"><strong>Explanation:</strong> ${escapeHtml(data.summary || data.root_cause || '')}</p>
                ${data.expected_security_effect ? `<p style="margin: 0; color: #a6e3a1;"><strong>Security Benefit:</strong> ${escapeHtml(data.expected_security_effect)}</p>` : ''}
            </div>

            <div style="position: relative; margin-top: 0.75rem;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.35rem; gap: 0.5rem; flex-wrap: wrap;">
                    <span style="font-size: 0.75rem; font-weight: 600; color: var(--text-muted); text-transform: uppercase;">Suggested Code Patch:</span>
                    <div style="display: flex; gap: 0.45rem;">
                        <button class="btn btn-sm btn-secondary" id="btn-copy-${findingId}" onclick="copyFixCode('${findingId}')" style="padding: 0.25rem 0.55rem; font-size: 0.72rem;">📋 Copy Fix</button>
                        <button class="btn btn-sm btn-primary" id="btn-apply-${findingId}" onclick="applyAndVerifyFix('${findingId}')" style="padding: 0.25rem 0.65rem; font-size: 0.72rem;">⚡ Apply & Verify</button>
                    </div>
                </div>
                <pre id="code-fix-${findingId}" class="finding-evidence" style="margin-bottom: 0; max-height: 250px; background: #0f172a; border-color: rgba(99, 102, 241, 0.2); color: #a6e3a1;"><code>${escapeHtml(fixCode)}</code></pre>
            </div>
            <div id="fix-verify-result-${findingId}" style="margin-top: 0.75rem; display: none;"></div>
        </div>
    `;
}

async function applyAndVerifyFix(findingId) {
    const btn = $(`btn-apply-${findingId}`);
    const resultBox = $(`fix-verify-result-${findingId}`);

    if (!isBackendOnline || currentProjectId === DEMO_OFFLINE_PROJECT_ID) {
        const f = DEMO_OFFLINE_DATA.findings.find(x => x.id === findingId);
        if (f) f.status = 'fixed';
        if (resultBox) {
            resultBox.style.display = 'block';
            resultBox.innerHTML = `<div style="padding: 0.65rem 0.85rem; background: rgba(16,185,129,0.12); border: 1px solid rgba(16,185,129,0.35); border-radius: 6px; color: #6ee7b7; font-size: 0.82rem;">✓ Demo Mode: Patch verified and finding marked as <strong>fixed</strong>.</div>`;
        }
        showToast('Demo fix applied & verified!', 'success');
        return;
    }

    if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ Verifying...';
    }
    if (resultBox) {
        resultBox.style.display = 'block';
        resultBox.innerHTML = `<div style="font-size: 0.82rem; color: var(--text-secondary);">Proposing patch, reviewing, and running dual-baseline verification...</div>`;
    }

    try {
        // 1. Propose remediation
        const propRes = await fetch(`${API_BASE}/remediation/propose/${findingId}`, { method: 'POST' });
        const propData = await propRes.json();
        if (!propRes.ok) throw new Error(propData.detail || 'Could not propose remediation');

        const proposalId = propData.id || propData.proposal_id;
        // 2. Approve proposal
        await fetch(`${API_BASE}/remediation/review/${proposalId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'approve' })
        });

        // 3. Verify & apply
        const verRes = await fetch(`${API_BASE}/remediation/verify/${proposalId}`, { method: 'POST' });
        const verData = await verRes.json();
        if (!verRes.ok) throw new Error(verData.detail || 'Verification failed');

        const passed = verData.status === 'verified' || verData.verified === true || verData.passed === true;
        if (resultBox) {
            resultBox.innerHTML = `<div style="padding: 0.65rem 0.85rem; background: ${passed ? 'rgba(16,185,129,0.12)' : 'rgba(245,158,11,0.12)'}; border: 1px solid ${passed ? 'rgba(16,185,129,0.35)' : 'rgba(245,158,11,0.35)'}; border-radius: 6px; color: ${passed ? '#6ee7b7' : '#fcd34d'}; font-size: 0.82rem;">
                ${passed ? '✅ Patch Applied & Verified!' : '⚠️ Verification Status: ' + escapeHtml(verData.status || 'completed')}
                ${verData.summary ? `<div style="margin-top: 0.25rem; color: var(--text-secondary);">${escapeHtml(verData.summary)}</div>` : ''}
            </div>`;
        }
        showToast(passed ? 'Fix applied and verified!' : 'Verification completed.', passed ? 'success' : 'info');
        if (btn) btn.textContent = '✓ Applied';
    } catch (e) {
        if (resultBox) {
            resultBox.innerHTML = `<div style="padding: 0.65rem 0.85rem; background: rgba(244,63,94,0.12); border: 1px solid rgba(244,63,94,0.35); border-radius: 6px; color: #fda4af; font-size: 0.82rem;">Verification notice: ${escapeHtml(e.message)}</div>`;
        }
        showToast(e.message, 'warning');
        if (btn) {
            btn.disabled = false;
            btn.textContent = '⚡ Apply & Verify';
        }
    }
}

function copyFixCode(findingId) {
    const codeEl = $(`code-fix-${findingId}`);
    const copyBtn = $(`btn-copy-${findingId}`);
    if (!codeEl) return;

    const textToCopy = codeEl.textContent;
    navigator.clipboard.writeText(textToCopy).then(() => {
        if (copyBtn) {
            const prev = copyBtn.textContent;
            copyBtn.textContent = '✓ Copied!';
            setTimeout(() => { copyBtn.textContent = prev; }, 1500);
        }
        showToast('Fix copied to clipboard', 'success', 2000);
    }).catch(() => {
        showToast('Copied to clipboard.', 'info', 2000);
    });
}

function setupFilters() {
    const cat = $('filter-category');
    const sev = $('filter-severity');
    const st = $('filter-status');
    const search = $('filter-search');
    if (cat) cat.addEventListener('change', loadFindings);
    if (sev) sev.addEventListener('change', loadFindings);
    if (st) st.addEventListener('change', loadFindings);
    if (search) {
        let debounceTimer = null;
        search.addEventListener('input', () => {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(loadFindings, 180);
        });
    }
}

// Sandbox
function setupSandbox() {
    const executeBtn = $('sandbox-execute-btn');
    const stopBtn = $('sandbox-stop-btn');

    if (executeBtn) {
        executeBtn.addEventListener('click', executeInSandbox);
    }
    if (stopBtn) {
        stopBtn.addEventListener('click', stopSandbox);
    }
}

async function executeInSandbox() {
    if (!currentProjectId) {
        alert('Please select a project first.');
        return;
    }

    const statusValue = $('sandbox-status-value');
    const executeBtn = $('sandbox-execute-btn');
    const stopBtn = $('sandbox-stop-btn');

    if (statusValue) statusValue.textContent = 'Starting...';
    if (executeBtn) executeBtn.disabled = true;
    if (stopBtn) stopBtn.disabled = false;

    try {
        const response = await fetch(`${API_BASE}/sandbox/execute`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ project_id: currentProjectId })
        });
        const data = await response.json();
        renderSandboxResults(data);
    } catch (e) {
        if (statusValue) statusValue.textContent = 'Error';
        $('sandbox-results').innerHTML = `<div class="error">Sandbox execution error: ${e.message}</div>`;
    } finally {
        if (executeBtn) executeBtn.disabled = false;
        if (stopBtn) stopBtn.disabled = true;
    }
}

async function stopSandbox() {
    if (!currentProjectId) return;
    try {
        await fetch(`${API_BASE}/sandbox/stop`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ project_id: currentProjectId })
        });
        $('sandbox-status-value').textContent = 'Stopped';
        $('sandbox-execute-btn').disabled = false;
        $('sandbox-stop-btn').disabled = true;
    } catch (e) {
        console.error('Stop sandbox error:', e);
    }
}

async function loadSandboxStatus() {
    if (!currentProjectId) {
        $('sandbox-status-value').textContent = 'No project selected';
        return;
    }

    try {
        const response = await fetch(`${API_BASE}/sandbox/status/${currentProjectId}`);
        const data = await response.json();
        renderSandboxResults(data);
    } catch (e) {
        $('sandbox-status-value').textContent = 'Idle';
    }
}

function renderSandboxResults(data) {
    if ($('sandbox-status-value')) $('sandbox-status-value').textContent = data.status || 'Idle';
    if ($('sandbox-method')) $('sandbox-method').textContent = data.method || 'Native/Docker';
    if ($('sandbox-checks')) $('sandbox-checks').textContent = data.checks_count || 0;

    const resultsContainer = $('sandbox-results');
    if (!resultsContainer) return;

    if (data.results) {
        let html = '<div class="sandbox-results-view">';
        if (data.results.findings) {
            html += `<h4>Runtime Findings (${data.results.findings.length})</h4>`;
            html += data.results.findings.map(f => `
                <div class="finding-item ${f.severity}">
                    <strong>${escapeHtml(f.title)}</strong> - ${escapeHtml(f.description || '')}
                </div>
            `).join('');
        }
        html += '</div>';
        resultsContainer.innerHTML = html;
    } else {
        resultsContainer.innerHTML = '';
    }
}

// Runtime
function setupRuntimeScan() {
    const scanBtn = $('runtime-scan-btn');
    const connectBtn = $('runtime-connect-btn');
    const clearEventsBtn = $('runtime-clear-events-btn');

    if (scanBtn) scanBtn.addEventListener('click', runLocalRuntimeScan);
    if (connectBtn) connectBtn.addEventListener('click', createProtectedProxy);
    if (clearEventsBtn) clearEventsBtn.addEventListener('click', clearRuntimeEvents);
}

async function clearRuntimeEvents() {
    if (!isBackendOnline) {
        showToast('Runtime events cleared (Demo Mode).', 'info');
        return;
    }
    try {
        const res = await fetch(`${API_BASE}/runtime/events/clear`, { method: 'POST' });
        if (res.ok) {
            showToast('Runtime security events cleared.', 'success');
            loadRuntimeDashboard();
        }
    } catch (e) {
        showToast(`Failed to clear events: ${e.message}`, 'error');
    }
}

async function runLocalRuntimeScan() {
    const urlInput = $('runtime-url-input');
    const msg = $('runtime-scan-message');
    const targetUrl = urlInput ? urlInput.value.trim() : 'http://127.0.0.1:8001';

    if (!targetUrl) {
        if (msg) msg.textContent = 'Please provide a valid application URL.';
        return;
    }

    if (!isBackendOnline) {
        if (msg) msg.textContent = `Demo Mode: Simulated runtime health scan on ${targetUrl} found 2 missing security headers (CSP, X-Frame-Options).`;
        return;
    }

    if (msg) msg.textContent = `Scanning ${targetUrl} for runtime vulnerabilities...`;

    try {
        const res = await fetch(`${API_BASE}/runtime/scan-direct`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: targetUrl, project_id: currentProjectId })
        });
        const data = await res.json();
        if (!res.ok) {
            throw new Error(data.detail || `Server returned ${res.status}`);
        }
        if (msg) msg.textContent = `Scan completed (HTTP ${data.status_code}). Found ${data.findings_count || 0} issues.`;
        loadRuntimeDashboard();
    } catch (e) {
        if (msg) msg.textContent = `Runtime scan error: ${e.message}`;
        showToast(`Runtime scan failed: ${e.message}`, 'error');
    }
}

function renderActiveProxyBanner(data) {
    const proxyResult = $('runtime-proxy-result');
    if (!proxyResult) return;
    proxyResult.innerHTML = `
        <div class="proxy-success" style="padding: 1rem; background: rgba(166,227,161,0.08); border: 1px solid #a6e3a1; border-radius: 6px; margin-top: 1rem;">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 0.5rem;">
                <div>
                    <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
                        <strong style="color: #a6e3a1;">🛡️ Mock Shield Port Active:</strong>
                        <a href="${escapeHtml(data.proxy_url)}" target="_blank" style="color: #89b4fa; font-weight: 600; text-decoration: underline;">${escapeHtml(data.proxy_url)}</a>
                        <span style="font-size: 0.75rem; background: rgba(137,180,250,0.2); color: #89b4fa; padding: 2px 6px; border-radius: 4px;">Mock Port: ${escapeHtml(data.port)}</span>
                        <span style="font-size: 0.75rem; background: rgba(166,227,161,0.2); color: #a6e3a1; padding: 2px 6px; border-radius: 4px;">${escapeHtml(data.waf_engine || 'Hyperion Engine')}</span>
                    </div>
                    <div style="font-size: 0.82rem; color: var(--text-muted, #a6adc8); margin-top: 0.35rem;">
                        Forwarding clean requests to real upstream port: <code style="color: #cdd6f4;">${escapeHtml(data.target_url)}</code>
                    </div>
                </div>
                <button class="btn btn-sm btn-secondary" onclick="disconnectProtectedProxy('${escapeHtml(data.project_id || currentProjectId || '')}')" style="font-size: 0.8rem; padding: 0.3rem 0.65rem;">Disconnect</button>
            </div>
            <p style="font-size: 0.82rem; margin-top: 0.65rem; color: #bac2de; line-height: 1.4;">
                Send your traffic through mock port <strong>${escapeHtml(data.proxy_url)}</strong>. It scans inputs with WAF inspection rules and blocks attacks before they reach <strong>${escapeHtml(data.target_url)}</strong>.
            </p>

            <!-- Live Attack Testing Console -->
            <div style="margin-top: 1rem; padding: 0.85rem; background: rgba(24,24,37,0.7); border: 1px solid rgba(137,180,250,0.25); border-radius: 6px;">
                <strong style="color: #89b4fa; font-size: 0.85rem;">⚡ Live Mock Port Verification Suite:</strong>
                <p style="font-size: 0.78rem; color: #a6adc8; margin: 0.3rem 0 0.6rem 0;">
                    Click any preset or enter a custom path/payload to fire a live HTTP request to mock port <code>:${escapeHtml(data.port)}</code>:
                </p>
                <div style="display: flex; gap: 0.4rem; flex-wrap: wrap;">
                    <button class="btn btn-sm btn-secondary" onclick="testMockPortRequest('${escapeHtml(data.proxy_url)}', '/api/health', 'GET')" style="font-size: 0.78rem;">🟢 Safe Request</button>
                    <button class="btn btn-sm btn-secondary" onclick="testMockPortRequest('${escapeHtml(data.proxy_url)}', '/api/users?id=1%20OR%201=1--', 'GET')" style="font-size: 0.78rem; color: #f38ba8; border-color: rgba(243,139,168,0.4);">🔴 SQL Injection Attack</button>
                    <button class="btn btn-sm btn-secondary" onclick="testMockPortRequest('${escapeHtml(data.proxy_url)}', '/files?path=../../etc/passwd', 'GET')" style="font-size: 0.78rem; color: #f38ba8; border-color: rgba(243,139,168,0.4);">🔴 Path Traversal Attack</button>
                    <button class="btn btn-sm btn-secondary" onclick="testMockPortRequest('${escapeHtml(data.proxy_url)}', '/run?cmd=%3Bwhoami', 'GET')" style="font-size: 0.78rem; color: #f38ba8; border-color: rgba(243,139,168,0.4);">🔴 Remote Code Exec Attack</button>
                    <button class="btn btn-sm btn-secondary" onclick="testMockPortRequest('${escapeHtml(data.proxy_url)}', '/search?q=%3Cscript%3Ealert(1)%3C/script%3E', 'GET')" style="font-size: 0.78rem; color: #f38ba8; border-color: rgba(243,139,168,0.4);">🔴 XSS Payload</button>
                </div>
                <div style="display: flex; gap: 0.45rem; margin-top: 0.65rem; flex-wrap: wrap;">
                    <input id="custom-waf-payload" type="text" placeholder="/api/items?q=test or /search?q=<script>alert(1)</script>" style="flex: 1; min-width: 220px; padding: 0.42rem 0.65rem; background: #0f172a; border: 1px solid rgba(255,255,255,0.14); border-radius: 5px; color: #e2e8f0; font-family: monospace; font-size: 0.78rem;">
                    <button class="btn btn-sm btn-primary" onclick="const p = document.getElementById('custom-waf-payload').value.trim() || '/'; testMockPortRequest('${escapeHtml(data.proxy_url)}', p.startsWith('/') ? p : '/' + p, 'GET')" style="font-size: 0.78rem;">Send Custom Probe</button>
                </div>
                <div id="mock-test-output" style="margin-top: 0.65rem; display: none; font-size: 0.8rem; font-family: monospace;"></div>
            </div>
        </div>
    `;
}

async function createProtectedProxy() {
    const urlInput = $('runtime-url-input');
    const proxyResult = $('runtime-proxy-result');
    const targetUrl = urlInput ? urlInput.value.trim() : 'http://127.0.0.1:8001';

    if (!targetUrl) {
        if (proxyResult) proxyResult.innerHTML = '<div class="error-msg" style="padding: 0.75rem; background: rgba(243,139,168,0.1); border: 1px solid #f38ba8; border-radius: 6px; color: #f38ba8;">Please specify a target application URL (e.g. http://127.0.0.1:8001).</div>';
        return;
    }

    if (!isBackendOnline) {
        renderActiveProxyBanner({
            proxy_url: 'http://127.0.0.1:54321',
            port: 54321,
            target_url: targetUrl.startsWith('http') ? targetUrl : `http://127.0.0.1:${targetUrl}`,
            waf_engine: 'Offline Demo Simulator',
            project_id: DEMO_OFFLINE_PROJECT_ID
        });
        showToast('Demo Mock Shield Port active (simulated offline mode).', 'info');
        return;
    }

    if (proxyResult) proxyResult.innerHTML = '<div class="loading"><div class="spinner"></div>Initializing Sentinel runtime protection proxy...</div>';

    try {
        const res = await fetch(`${API_BASE}/proxy/create`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ target_url: targetUrl, project_id: currentProjectId })
        });
        const data = await res.json();

        if (!res.ok) {
            const errorDetail = data.detail || data.message || `Server returned error status ${res.status}`;
            if (proxyResult) {
                proxyResult.innerHTML = `<div class="error-msg" style="padding: 0.75rem; background: rgba(243,139,168,0.1); border: 1px solid #f38ba8; border-radius: 6px; color: #f38ba8; margin-top: 1rem;">
                    <strong>Proxy Startup Failed:</strong> ${escapeHtml(errorDetail)}
                </div>`;
            }
            return;
        }

        if (data.proxy_url && typeof data.proxy_url === 'string' && data.proxy_url.startsWith('http')) {
            renderActiveProxyBanner(data);
        } else {
            if (proxyResult) {
                proxyResult.innerHTML = `<div class="error-msg" style="padding: 0.75rem; background: rgba(243,139,168,0.1); border: 1px solid #f38ba8; border-radius: 6px; color: #f38ba8; margin-top: 1rem;">
                    Proxy listener started, but received an unexpected response format.
                </div>`;
            }
        }
        loadRuntimeDashboard();
    } catch (e) {
        if (proxyResult) {
            proxyResult.innerHTML = `<div class="error-msg" style="padding: 0.75rem; background: rgba(243,139,168,0.1); border: 1px solid #f38ba8; border-radius: 6px; color: #f38ba8; margin-top: 1rem;">
                Proxy creation error: ${escapeHtml(e.message)}
            </div>`;
        }
    }
}

async function disconnectProtectedProxy(projectId) {
    const proxyResult = $('runtime-proxy-result');
    try {
        const url = projectId ? `${API_BASE}/proxy/${projectId}/disconnect` : `${API_BASE}/proxy/disconnect`;
        const res = await fetch(url, { method: 'POST' });
        if (proxyResult) {
            proxyResult.innerHTML = '<div style="padding: 0.75rem; background: rgba(147,154,183,0.1); border: 1px solid #6c7086; border-radius: 6px; color: #bac2de; margin-top: 1rem;">Protected proxy disconnected.</div>';
        }
        loadRuntimeDashboard();
    } catch (e) {
        if (proxyResult) proxyResult.innerHTML = `<div class="error">Disconnect error: ${escapeHtml(e.message)}</div>`;
    }
}

async function loadRuntimeDashboard() {
    if (!isBackendOnline) {
        if ($('runtime-total-events')) $('runtime-total-events').textContent = 14;
        if ($('runtime-blocked-events')) $('runtime-blocked-events').textContent = 9;
        if ($('runtime-suspicious-events')) $('runtime-suspicious-events').textContent = 5;
        if ($('runtime-sql-injection')) $('runtime-sql-injection').textContent = 4;
        if ($('runtime-xss')) $('runtime-xss').textContent = 3;
        if ($('runtime-rate-abuse')) $('runtime-rate-abuse').textContent = 2;
        const listContainer = $('runtime-events-list');
        if (listContainer) {
            listContainer.innerHTML = `<div class="events-list">
                <div class="event-item danger"><div class="event-header"><span class="event-type">DB_QUERY</span><span class="event-action">BLOCKED</span></div><div class="event-endpoint">Endpoint: /api/users?id=1 OR 1=1--</div><div class="event-evidence">SQL injection signature matched</div></div>
                <div class="event-item danger"><div class="event-header"><span class="event-type">PATH_TRAVERSAL</span><span class="event-action">BLOCKED</span></div><div class="event-endpoint">Endpoint: /files?path=../../etc/passwd</div><div class="event-evidence">Path traversal sequence detected</div></div>
            </div>`;
        }
        return;
    }

    try {
        // Restore active proxy banner if user navigated away and returned
        const proxyResult = $('runtime-proxy-result');
        if (proxyResult && !proxyResult.innerHTML.trim()) {
            const statusUrl = currentProjectId ? `${API_BASE}/proxy/${currentProjectId}/status` : `${API_BASE}/proxy/status`;
            const pRes = await fetch(statusUrl).catch(() => null);
            if (pRes && pRes.ok) {
                const pData = await pRes.json();
                if (pData.active && pData.proxy_url) {
                    renderActiveProxyBanner(pData);
                }
            }
        }

        const statsRes = await fetch(`${API_BASE}/runtime/stats`);
        const stats = await statsRes.json();

        if ($('runtime-total-events')) $('runtime-total-events').textContent = stats.total_events || 0;
        if ($('runtime-blocked-events')) $('runtime-blocked-events').textContent = stats.blocked || 0;
        if ($('runtime-suspicious-events')) $('runtime-suspicious-events').textContent = stats.suspicious || 0;
        if ($('runtime-sql-injection')) $('runtime-sql-injection').textContent = stats.sql_injection || 0;
        if ($('runtime-xss')) $('runtime-xss').textContent = stats.xss || 0;
        if ($('runtime-rate-abuse')) $('runtime-rate-abuse').textContent = stats.rate_abuse || 0;

        const eventsRes = await fetch(`${API_BASE}/runtime/events?limit=25`);
        const eventsData = await eventsRes.json();
        const events = eventsData.events || [];

        const listContainer = $('runtime-events-list');
        if (!listContainer) return;

        if (events.length === 0) {
            listContainer.innerHTML = '<div class="empty-state">No runtime security events recorded yet. Send requests through the protected proxy to monitor live traffic.</div>';
            return;
        }

        let html = '<div class="events-list">';
        events.forEach(event => {
            const actionClass = event.action === 'BLOCKED' ? 'danger' :
                              event.action === 'THROTTLED' ? 'warning' : 'info';
            html += `<div class="event-item ${actionClass}">
                <div class="event-header">
                    <span class="event-type">${escapeHtml(event.event_type)}</span>
                    <span class="event-action">${escapeHtml(event.action)}</span>
                    <span class="event-time">${event.timestamp ? new Date(event.timestamp).toLocaleTimeString() : ''}</span>
                </div>
                ${event.endpoint ? `<div class="event-endpoint">Endpoint: ${escapeHtml(event.endpoint)}</div>` : ''}
                ${event.evidence ? `<div class="event-evidence">${escapeHtml(event.evidence)}</div>` : ''}
                <div class="event-meta">
                    <span>Confidence: ${escapeHtml(event.confidence || 'HIGH')}</span>
                    ${event.request_id ? `<span>Request: ${escapeHtml(event.request_id)}</span>` : ''}
                </div>
            </div>`;
        });
        html += '</div>';
        listContainer.innerHTML = html;

    } catch (e) {
        if ($('runtime-events-list')) {
            $('runtime-events-list').innerHTML = '<div class="empty-state">No runtime events recorded.</div>';
        }
    }
}

function startRuntimeAutoRefresh() {
    if (runtimeRefreshInterval) clearInterval(runtimeRefreshInterval);
    runtimeRefreshInterval = setInterval(loadRuntimeDashboard, 3000);
}

// Sentinel
async function loadSentinelStatus() {
    if (!currentProjectId) {
        $('sentinel-status-value').textContent = 'No project selected';
        return;
    }

    try {
        const response = await fetch(`${API_BASE}/sentinel/${currentProjectId}/status`);
        const data = await response.json();

        $('sentinel-status-value').textContent = data.enabled ? 'Enabled' : 'Not Integrated';
        const policy = data.integration?.policy_name || 'Runtime proxy';
        const engine = data.native_engine?.available ? 'C++ Hyperion Engine active' : 'Python fallback';
        $('sentinel-framework').textContent = policy + ' · ' + engine;

        // Load protections
        const protectionsResp = await fetch(`${API_BASE}/sentinel/${currentProjectId}/protections`);
        const protectionsData = await protectionsResp.json();

        let html = '<div class="protections-grid">';
        (protectionsData.protections || []).forEach(protection => {
            html += `<div class="protection-item">
                <div class="protection-name">${escapeHtml(protection.name)}</div>
                <div class="protection-description">${escapeHtml(protection.description)}</div>
                <div class="protection-status ${protection.enabled ? 'enabled' : 'disabled'}">
                    ${protection.enabled ? '✓ Enabled' : '○ Available'}
                </div>
            </div>`;
        });
        html += '</div>';
        $('protections-list').innerHTML = html;

    } catch (e) {
        console.error('Failed to load Sentinel status:', e);
    }
}

function setupSentinel() {
    const previewBtn = $('sentinel-preview-btn');
    const enableBtn = $('sentinel-enable-btn');
    const confirmBtn = $('sentinel-confirm-btn');
    const cancelBtn = $('sentinel-cancel-btn');

    if (previewBtn) previewBtn.addEventListener('click', previewSentinelIntegration);
    if (enableBtn) enableBtn.addEventListener('click', enableSentinel);
    if (confirmBtn) confirmBtn.addEventListener('click', enableSentinel);
    if (cancelBtn) cancelBtn.addEventListener('click', () => {
        const preview = $('sentinel-preview');
        if (preview) preview.style.display = 'none';
    });
}

async function previewSentinelIntegration() {
    if (!currentProjectId) return;
    try {
        const res = await fetch(`${API_BASE}/sentinel/${currentProjectId}/preview`);
        const data = await res.json();
        const previewEl = $('sentinel-preview');
        const contentEl = $('sentinel-preview-content');
        if (contentEl && previewEl) {
            contentEl.textContent = data.patch_diff || data.preview || 'Ready to inject Sentinel RASP middleware.';
            previewEl.style.display = 'block';
        }
        if ($('sentinel-enable-btn')) $('sentinel-enable-btn').disabled = false;
    } catch (e) {
        alert('Preview failed: ' + e.message);
    }
}

async function enableSentinel() {
    if (!currentProjectId) return;
    try {
        const res = await fetch(`${API_BASE}/sentinel/${currentProjectId}/enable`, { method: 'POST' });
        if (res.ok) {
            alert('Sentinel RASP enabled successfully for project!');
            loadSentinelStatus();
            checkSentinelStatus();
        }
    } catch (e) {
        alert('Enable failed: ' + e.message);
    }
}

// Reports
function setupReports() {
    const jsonBtn = $('report-json-btn');
    const htmlBtn = $('report-html-btn');
    const pdfBtn = $('report-pdf-btn');

    if (jsonBtn) jsonBtn.addEventListener('click', () => exportReport('json'));
    if (htmlBtn) htmlBtn.addEventListener('click', () => exportReport('html'));
    if (pdfBtn) pdfBtn.addEventListener('click', () => exportReport('pdf'));
}

async function exportReport(format) {
    if (!currentScanId) {
        showToast('No scan selected to export.', 'warning');
        return;
    }
    if (!isBackendOnline || currentProjectId === DEMO_OFFLINE_PROJECT_ID) {
        const payload = {
            scan: getOfflineDashboardPayload().latest_scan,
            project: DEMO_OFFLINE_DATA.project,
            findings: DEMO_OFFLINE_DATA.findings
        };
        if (format === 'json') {
            const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `vibeflare-demo-report.json`;
            a.click();
            URL.revokeObjectURL(url);
            showToast('Downloaded demo JSON report.', 'success');
        } else {
            showToast('Full HTML/PDF export requires the local FastAPI backend.', 'info');
        }
        return;
    }
    const downloadParam = (format === 'json' || format === 'html') ? '&download=true' : '';
    window.open(`${API_BASE}/reports/scan/${currentScanId}/export?format=${format}${downloadParam}`, '_blank');
}

async function loadReportPreview() {
    const previewEl = $('report-preview-content');
    if (!previewEl) return;

    if (!currentScanId) {
        previewEl.innerHTML = '<div class="empty-state">No scan report selected. Run or select a scan first.</div>';
        return;
    }

    try {
        let data;
        if (!isBackendOnline || currentProjectId === DEMO_OFFLINE_PROJECT_ID) {
            data = {
                scan: getOfflineDashboardPayload().latest_scan,
                findings: DEMO_OFFLINE_DATA.findings,
                total_findings: DEMO_OFFLINE_DATA.findings.length
            };
        } else {
            const res = await fetch(`${API_BASE}/reports/scan/${currentScanId}`);
            data = await res.json();
        }
        const bySev = data.scan?.summary?.by_severity || {};
        previewEl.innerHTML = `
            <div class="report-summary-grid">
                <div class="report-summary-card"><div class="label">Total Findings</div><div class="value">${data.total_findings ?? (data.findings || []).length}</div></div>
                <div class="report-summary-card"><div class="label">Critical</div><div class="value" style="color: var(--critical);">${bySev.critical ?? 0}</div></div>
                <div class="report-summary-card"><div class="label">High</div><div class="value" style="color: var(--high);">${bySev.high ?? 0}</div></div>
                <div class="report-summary-card"><div class="label">Medium / Low</div><div class="value" style="color: var(--medium);">${(bySev.medium ?? 0) + (bySev.low ?? 0)}</div></div>
            </div>
            <details>
                <summary style="cursor: pointer; color: var(--text-secondary); margin-bottom: 0.5rem; font-size: 0.85rem;">View Raw JSON Payload</summary>
                <pre style="max-height: 400px; overflow: auto; background: #1e1e2e; color: #cdd6f4; padding: 1rem; border-radius: 6px;">${escapeHtml(JSON.stringify(data, null, 2))}</pre>
            </details>
        `;
    } catch (e) {
        previewEl.innerHTML = '<div class="error">Failed to load report preview.</div>';
    }
}

// Gemma AI & Sentinel Badges
async function checkGemmaStatus() {
    try {
        const res = await fetch(`${API_BASE}/settings`);
        if (res.ok) {
            const data = await res.json();
            updateGemmaBadge(data);
        }
    } catch (e) {
        const badgeText = $('gemma-status-text');
        if (badgeText) badgeText.textContent = 'Gemma: Offline Fallback';
    }
}

function updateGemmaBadge(settings) {
    const badgeText = $('gemma-status-text');
    const badge = $('gemma-status-badge');
    if (!badgeText || !badge) return;
    badge.style.cursor = 'pointer';
    badge.title = 'Click to open AI model settings';
    if (!badge.dataset.listenerSet) {
        badge.addEventListener('click', () => showSection('settings'));
        badge.dataset.listenerSet = 'true';
    }
    if (settings && settings.has_api_key) {
        badgeText.textContent = `Gemma: ${settings.model_name || 'gemma-4-31b-it'}`;
        badge.classList.add('connected');
    } else {
        badgeText.textContent = 'Gemma: Offline Fallback';
        badge.classList.remove('connected');
    }
}

async function setupSettings() {
    const saveBtn = $('save-settings-btn');
    const testBtn = $('test-settings-btn');
    const clearBtn = $('clear-settings-btn');
    const toggleBtn = $('toggle-key-visibility-btn');
    const keyInput = $('settings-api-key');
    const modelSelect = $('settings-model');
    const endpointInput = $('settings-endpoint');
    const statusBox = $('settings-status-box');

    if (toggleBtn && keyInput) {
        toggleBtn.addEventListener('click', () => {
            if (keyInput.type === 'password') {
                keyInput.type = 'text';
                toggleBtn.textContent = 'Hide';
            } else {
                keyInput.type = 'password';
                toggleBtn.textContent = 'Show';
            }
        });
    }

    async function loadSettingsData() {
        try {
            const res = await fetch(`${API_BASE}/settings`);
            if (!res.ok) return;
            const data = await res.json();
            if (modelSelect && data.model_name) modelSelect.value = data.model_name;
            if (endpointInput && data.endpoint) endpointInput.value = data.endpoint;
            if (keyInput) {
                if (data.masked_key) {
                    keyInput.placeholder = `Key Configured (${data.masked_key})`;
                } else {
                    keyInput.placeholder = 'AIzaSy... (Paste your Gemini API key)';
                }
            }
            updateGemmaBadge(data);
        } catch (e) {}
    }

    if (saveBtn) {
        saveBtn.addEventListener('click', async () => {
            saveBtn.disabled = true;
            saveBtn.textContent = 'Saving...';
            try {
                const payload = {
                    api_key: keyInput ? keyInput.value.trim() : '',
                    model_name: modelSelect ? modelSelect.value : 'gemma-4-31b-it',
                    endpoint: endpointInput ? endpointInput.value.trim() : ''
                };
                const res = await fetch(`${API_BASE}/settings`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                const data = await res.json();
                if (statusBox) {
                    statusBox.style.display = 'block';
                    statusBox.style.background = 'rgba(166,227,161,0.15)';
                    statusBox.style.border = '1px solid #a6e3a1';
                    statusBox.style.color = '#a6e3a1';
                    statusBox.innerHTML = `<strong>Settings Saved!</strong> Model: <code>${escapeHtml(data.model_name)}</code>. ${data.has_api_key ? 'Live Gemini/Gemma AI key activated.' : 'Running in deterministic offline fallback mode.'}`;
                }
                if (keyInput && payload.api_key) {
                    keyInput.value = '';
                }
                await loadSettingsData();
            } catch (e) {
                if (statusBox) {
                    statusBox.style.display = 'block';
                    statusBox.style.background = 'rgba(243,139,168,0.15)';
                    statusBox.style.border = '1px solid #f38ba8';
                    statusBox.style.color = '#f38ba8';
                    statusBox.innerHTML = `<strong>Error saving settings:</strong> ${escapeHtml(e.message)}`;
                }
            } finally {
                saveBtn.disabled = false;
                saveBtn.textContent = '💾 Save Settings';
            }
        });
    }

    if (testBtn) {
        testBtn.addEventListener('click', async () => {
            testBtn.disabled = true;
            testBtn.textContent = 'Testing connection...';
            if (statusBox) {
                statusBox.style.display = 'block';
                statusBox.style.background = 'rgba(137,180,250,0.15)';
                statusBox.style.border = '1px solid #89b4fa';
                statusBox.style.color = '#89b4fa';
                statusBox.innerHTML = 'Testing connection to Gemini API (gemma-4-31b-it)...';
            }
            try {
                const payload = {
                    api_key: keyInput ? keyInput.value.trim() : '',
                    model_name: modelSelect ? modelSelect.value : 'gemma-4-31b-it',
                    endpoint: endpointInput ? endpointInput.value.trim() : ''
                };
                const res = await fetch(`${API_BASE}/settings/test`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                const data = await res.json();
                if (statusBox) {
                    if (data.success) {
                        statusBox.style.background = 'rgba(166,227,161,0.15)';
                        statusBox.style.border = '1px solid #a6e3a1';
                        statusBox.style.color = '#a6e3a1';
                        statusBox.innerHTML = `<strong>Connection Successful!</strong> ${escapeHtml(data.message)}`;
                    } else {
                        statusBox.style.background = 'rgba(243,139,168,0.15)';
                        statusBox.style.border = '1px solid #f38ba8';
                        statusBox.style.color = '#f38ba8';
                        statusBox.innerHTML = `<strong>Connection Check:</strong> ${escapeHtml(data.error)}`;
                    }
                }
            } catch (e) {
                if (statusBox) {
                    statusBox.style.background = 'rgba(243,139,168,0.15)';
                    statusBox.style.border = '1px solid #f38ba8';
                    statusBox.style.color = '#f38ba8';
                    statusBox.innerHTML = `<strong>Connection Test Error:</strong> ${escapeHtml(e.message)}`;
                }
            } finally {
                testBtn.disabled = false;
                testBtn.textContent = '⚡ Test Connection';
            }
        });
    }

    if (clearBtn) {
        clearBtn.addEventListener('click', async () => {
            if (!confirm('Clear your custom Gemini API key and switch back to offline fallback?')) return;
            try {
                await fetch(`${API_BASE}/settings`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ api_key: '', model_name: 'gemma-4-31b-it' })
                });
                if (keyInput) {
                    keyInput.value = '';
                    keyInput.placeholder = 'AIzaSy... (Paste your Gemini API key)';
                }
                if (statusBox) {
                    statusBox.style.display = 'block';
                    statusBox.style.background = 'rgba(147,154,183,0.15)';
                    statusBox.style.border = '1px solid #6c7086';
                    statusBox.style.color = '#bac2de';
                    statusBox.innerHTML = 'API key removed. Vibeflare Lite is now operating in 100% offline fallback mode.';
                }
                await loadSettingsData();
            } catch (e) {
                alert('Error resetting settings: ' + e.message);
            }
        });
    }

    await loadSettingsData();
}

async function checkSentinelStatus() {
    const badgeText = $('sentinel-status-text');
    const badge = $('sentinel-status-badge');
    if (!badgeText || !badge) return;

    if (!currentProjectId) {
        badgeText.textContent = 'Sentinel RASP';
        return;
    }

    try {
        const response = await fetch(`${API_BASE}/sentinel/${currentProjectId}/status`);
        const data = await response.json();
        if (data.enabled) {
            badgeText.textContent = 'Sentinel Active';
            badge.classList.add('active');
        } else {
            badgeText.textContent = 'Sentinel RASP';
        }
    } catch (e) {
        badgeText.textContent = 'Sentinel RASP';
    }
}

// History
async function loadHistory() {
    const container = $('history-list');
    if (!container) return;

    if (!currentProjectId) {
        container.innerHTML = '<div class="empty-state">Select a project to view its scan history.</div>';
        return;
    }

    try {
        const response = await fetch(`${API_BASE}/projects/${currentProjectId}/dashboard`);
        const data = await response.json();
        const history = data.scan_history || [];

        if (history.length === 0) {
            container.innerHTML = '<div class="empty-state">No scan history recorded for this project yet.</div>';
            return;
        }

        container.innerHTML = history.map(h => `
            <div class="history-item" style="padding: 1rem; background: rgba(255,255,255,0.03); border-radius: 6px; margin-bottom: 0.75rem; display: flex; justify-content: space-between; align-items: center;">
                <div>
                    <strong>Scan #${h.id.slice(0, 8)}</strong>
                    <div style="font-size: 0.85rem; color: var(--text-muted);">${new Date(h.created_at).toLocaleString()}</div>
                </div>
                <div style="display: flex; gap: 1rem; align-items: center;">
                    <span class="badge ${h.status === 'completed' ? 'success' : 'warning'}">${h.status}</span>
                    <button class="btn btn-sm btn-secondary" onclick="viewHistoricScan('${h.id}')">View Report</button>
                </div>
            </div>
        `).join('');
    } catch (e) {
        container.innerHTML = '<div class="empty-state error">Failed to load scan history.</div>';
    }
}

function viewHistoricScan(scanId) {
    currentScanId = scanId;
    showSection('findings');
    loadFindings();
}

// Actions
async function acknowledgeFinding(findingId) {
    if (!isBackendOnline || currentProjectId === DEMO_OFFLINE_PROJECT_ID) {
        const f = DEMO_OFFLINE_DATA.findings.find(x => x.id === findingId);
        if (f) f.status = 'acknowledged';
        showToast('Finding acknowledged (Demo Mode).', 'success');
        loadFindings();
        return;
    }
    try {
        const res = await fetch(`${API_BASE}/reports/findings/${findingId}/status`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'acknowledged' })
        });
        if (!res.ok) throw new Error('Update failed');
        showToast('Finding acknowledged.', 'success');
        loadFindings();
    } catch (e) {
        showToast('Failed to acknowledge finding.', 'error');
    }
}

async function selectProject(projectId) {
    clearInterval(scanInterval);
    currentProjectId = projectId;
    currentScanId = null;
    currentScanProjectId = null;
    showSection('dashboard');
}

function setupDataClear() {
    const clearBtn = $('clear-data-btn');
    if (!clearBtn) return;
    clearBtn.addEventListener('click', async () => {
        if (!confirm('Are you sure you want to clear all projects, scans, and finding data?')) return;
        try {
            const res = await fetch(`${API_BASE}/projects/clear-all`, { method: 'DELETE' });
            if (res.ok) {
                currentProjectId = null;
                currentScanId = null;
                clearDashboard();
                loadProjects();
                alert('All data cleared.');
            } else {
                alert('Failed to clear data from server: ' + res.statusText);
            }
        } catch (e) {
            alert('Error clearing data: ' + e.message);
        }
    });
}

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = String(text);
    return div.innerHTML;
}

window.loadSampleDemoProject = async function() {
    const btn = $('load-sample-btn');
    const oldText = btn ? btn.innerHTML : '';
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '⚡ Seeding demo...';
    }
    try {
        const res = await fetch(`${API_BASE}/projects/seed-demo`, { method: 'POST' });
        const data = await res.json();
        currentProjectId = data.project_id || 'demo-sample-id';
        await loadProjects();
        await loadDashboard();
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '✅ Sample Loaded!';
            setTimeout(() => { btn.innerHTML = oldText || '⚡ Load Sample Project'; }, 2500);
        }
    } catch (e) {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = oldText || '⚡ Load Sample Project';
        }
        alert('Could not seed sample project: ' + e.message);
    }
};

window.testMockPortRequest = async function(proxyUrl, path, method) {
    const out = $('mock-test-output');
    if (!out) return;
    out.style.display = 'block';
    out.innerHTML = `<span style="color:#89b4fa;">⏳ Sending ${method} ${escapeHtml(path)} to Mock Port...</span>`;

    if (!isBackendOnline) {
        const decoded = decodeURIComponent(path);
        const attackRules = [
            { name: 'SQL injection', re: /union\s+select|or\s+1=1|--/i },
            { name: 'Path traversal', re: /\.\.[/\\]/ },
            { name: 'OS command injection', re: /[;&|]\s*(whoami|id|dir|ls|cat)/i },
            { name: 'XSS payload', re: /<script|onerror=|javascript:/i }
        ];
        const matched = attackRules.find(r => r.re.test(decoded));
        if (matched) {
            out.innerHTML = `<div style="background: rgba(243,139,168,0.15); border: 1px solid #f38ba8; border-radius: 6px; padding: 0.75rem; color: #f38ba8;">
                <strong>🛡️ ATTACK INTERCEPTED & BLOCKED! (HTTP 403 Forbidden - Demo)</strong><br>
                <span style="color: #cdd6f4;">Endpoint:</span> <code>${escapeHtml(path)}</code><br>
                <span style="color: #cdd6f4;">Threat Classification:</span> <strong>${escapeHtml(matched.name)}</strong>
            </div>`;
        } else {
            out.innerHTML = `<div style="background: rgba(166,227,161,0.15); border: 1px solid #a6e3a1; border-radius: 6px; padding: 0.75rem; color: #a6e3a1;">
                <strong>✅ SAFE REQUEST FORWARDED (HTTP 200 OK - Demo)</strong><br>
                <span style="color: #cdd6f4;">Endpoint:</span> <code>${escapeHtml(path)}</code>
            </div>`;
        }
        return;
    }

    try {
        const resp = await fetch(`${proxyUrl}${path}`, {
            method: method,
            headers: { 'Accept': 'application/json, text/plain, */*' }
        });
        const isBlocked = resp.status === 403;
        const text = await resp.text();
        let parsed = null;
        try { parsed = JSON.parse(text); } catch (e) {}

        if (isBlocked) {
            const reason = parsed ? (parsed.reason || parsed.detail) : 'Threat Detected';
            out.innerHTML = `
                <div style="background: rgba(243,139,168,0.15); border: 1px solid #f38ba8; border-radius: 6px; padding: 0.75rem; color: #f38ba8;">
                    <strong>🛡️ ATTACK INTERCEPTED & BLOCKED! (HTTP 403 Forbidden)</strong><br>
                    <span style="color: #cdd6f4;">Endpoint:</span> <code>${escapeHtml(path)}</code><br>
                    <span style="color: #cdd6f4;">Threat Classification:</span> <strong>${escapeHtml(reason)}</strong><br>
                    <span style="color: #a6adc8; font-size: 0.78rem;">Result: The malicious request was dropped by Shipcheck WAF on the mock port before it could ever touch your real server port!</span>
                </div>
            `;
        } else if (resp.status === 200) {
            out.innerHTML = `
                <div style="background: rgba(166,227,161,0.15); border: 1px solid #a6e3a1; border-radius: 6px; padding: 0.75rem; color: #a6e3a1;">
                    <strong>✅ SAFE REQUEST FORWARDED (HTTP 200 OK)</strong><br>
                    <span style="color: #cdd6f4;">Endpoint:</span> <code>${escapeHtml(path)}</code><br>
                    <span style="color: #a6adc8; font-size: 0.78rem;">Result: Request inspected cleanly and safely passed to your application.</span>
                </div>
            `;
        } else if (resp.status === 502) {
            out.innerHTML = `
                <div style="background: rgba(249,226,175,0.15); border: 1px solid #f9e2af; border-radius: 6px; padding: 0.75rem; color: #f9e2af;">
                    <strong>⚡ INSPECTION PASSED (HTTP 502 Upstream Standby)</strong><br>
                    <span style="color: #cdd6f4;">Endpoint:</span> <code>${escapeHtml(path)}</code><br>
                    <span style="color: #a6adc8; font-size: 0.78rem;">Result: Request was verified clean of attacks and allowed to proceed, but your upstream application server is not currently listening.</span>
                </div>
            `;
        } else {
            out.innerHTML = `
                <div style="background: rgba(147,154,183,0.15); border: 1px solid #6c7086; border-radius: 6px; padding: 0.75rem; color: #bac2de;">
                    <strong>RESPONSE (HTTP ${resp.status})</strong><br>
                    <span style="color: #cdd6f4;">Status:</span> ${resp.status} ${escapeHtml(resp.statusText)}
                </div>
            `;
        }
        await loadRuntimeDashboard();
    } catch (err) {
        out.innerHTML = `<div style="color: #f38ba8; padding: 0.5rem;">Request test error: ${escapeHtml(err.message)}</div>`;
    }
};

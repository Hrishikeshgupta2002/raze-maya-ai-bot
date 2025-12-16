// Transcript Analysis Dashboard JavaScript

let analysisData = null;
let isAnalyzing = false;
let statusCheckInterval = null;

// Load analysis data on page load
async function loadAnalysis() {
    try {
        const response = await fetch('/api/analysis');
        if (!response.ok) {
            if (response.status === 404) {
                // Show transcript input if no analysis exists
                document.getElementById('transcript-input-section').style.display = 'block';
                document.getElementById('loading').style.display = 'none';
                return;
            } else {
                const error = await response.json();
                showError(error.error || 'Failed to load analysis');
                return;
            }
        }
        
        analysisData = await response.json();
        renderAnalysis(analysisData);
        
        document.getElementById('loading').style.display = 'none';
        document.getElementById('content').style.display = 'block';
        document.getElementById('transcript-input-section').style.display = 'none';
    } catch (error) {
        showError('Failed to load analysis: ' + error.message);
    }
}

// Analyze transcript from UI
async function analyzeTranscript() {
    const transcriptInput = document.getElementById('transcript-input');
    const transcript = transcriptInput.value.trim();
    
    if (!transcript || transcript.length < 50) {
        showStatus('Please paste a transcript (at least 50 characters).', 'error');
        return;
    }
    
    if (isAnalyzing) {
        showStatus('Analysis already in progress. Please wait...', 'info');
        return;
    }
    
    isAnalyzing = true;
    const analyzeBtn = document.getElementById('analyze-btn');
    const statusEl = document.getElementById('transcript-status');
    
    analyzeBtn.disabled = true;
    analyzeBtn.textContent = '⏳ Analyzing...';
    statusEl.textContent = 'Saving transcript and starting analysis...';
    statusEl.className = 'status-message status-info';
    
    // Hide content and show loading
    document.getElementById('content').style.display = 'none';
    document.getElementById('loading').style.display = 'block';
    document.getElementById('loading-message').textContent = 'Processing transcript through 4-layer architecture...';
    
    try {
        // Save transcript and trigger analysis
        const response = await fetch('/api/analyze', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ transcript })
        });
        
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to start analysis');
        }
        
        const result = await response.json();
        showStatus('Analysis started! This may take a few minutes...', 'success');
        
        // Poll for analysis completion
        startStatusPolling();
        
    } catch (error) {
        isAnalyzing = false;
        analyzeBtn.disabled = false;
        analyzeBtn.textContent = '🔍 Analyze Transcript';
        showStatus('Error: ' + error.message, 'error');
        document.getElementById('loading').style.display = 'none';
        document.getElementById('transcript-input-section').style.display = 'block';
    }
}

// Load existing analysis
async function loadExistingAnalysis() {
    document.getElementById('transcript-input-section').style.display = 'none';
    document.getElementById('loading').style.display = 'block';
    document.getElementById('loading-message').textContent = 'Loading existing analysis...';
    await loadAnalysis();
}

// Poll for analysis status
function startStatusPolling() {
    if (statusCheckInterval) {
        clearInterval(statusCheckInterval);
    }
    
    let attempts = 0;
    const maxAttempts = 300; // 5 minutes max (1 second intervals)
    
    statusCheckInterval = setInterval(async () => {
        attempts++;
        
        try {
            const statusResponse = await fetch('/api/analysis/status');
            const status = await statusResponse.json();
            
            if (status.status === 'complete') {
                clearInterval(statusCheckInterval);
                statusCheckInterval = null;
                isAnalyzing = false;
                
                // Wait a moment for file to be fully written
                await new Promise(resolve => setTimeout(resolve, 1000));
                
                // Load the completed analysis
                await loadAnalysis();
            } else if (attempts >= maxAttempts) {
                clearInterval(statusCheckInterval);
                statusCheckInterval = null;
                isAnalyzing = false;
                showError('Analysis is taking longer than expected. Please check the console or try again.');
                document.getElementById('loading').style.display = 'none';
                document.getElementById('transcript-input-section').style.display = 'block';
            } else {
                // Update loading message with progress
                const minutes = Math.floor(attempts / 60);
                const seconds = attempts % 60;
                document.getElementById('loading-message').textContent = 
                    `Processing transcript... (${minutes}m ${seconds}s elapsed)`;
            }
        } catch (error) {
            console.error('Error checking status:', error);
        }
    }, 1000); // Check every second
}

function showStatus(message, type = 'info') {
    const statusEl = document.getElementById('transcript-status');
    statusEl.textContent = message;
    statusEl.className = `status-message status-${type}`;
}

function showError(message) {
    document.getElementById('loading').style.display = 'none';
    document.getElementById('error').style.display = 'block';
    document.getElementById('error-message').textContent = message;
}

function renderAnalysis(data) {
    // Overview
    document.getElementById('domain').textContent = data.layer0?.domain || 'Unknown';
    document.getElementById('project-name').textContent = data.layer1?.project_name || 'Unknown';
    document.getElementById('actors-count').textContent = data.layer1?.actors?.length || 0;
    document.getElementById('modules-count').textContent = data.layer2?.modules?.length || 0;
    document.getElementById('features-count').textContent = data.layer3?.features?.length || 0;
    document.getElementById('stories-count').textContent = data.layer4?.user_stories?.length || 0;
    document.getElementById('scope-count').textContent = data.scope_v0_table?.length || 0;
    document.getElementById('rules-count').textContent = data.business_rules?.rules?.length || 0;
    document.getElementById('problem-statement').textContent = data.layer1?.problem_statement || 'Not specified';

    // User Flow
    renderUserFlow(data.user_flow);
    
    // Business Rules
    renderBusinessRules(data.business_rules);
    
    // Data Model
    renderDataModel(data.data_model);
    
    // System Architecture
    renderSystemArchitecture(data.system_architecture);
    
    // Notifications
    renderNotifications(data.notifications);
    
    // Roles & Permissions
    renderRolesPermissions(data.roles_permissions);
    
    // Risks & Mitigations
    renderRisksMitigations(data.risks_mitigations);
    
    // Analytics & Metrics
    renderAnalyticsMetrics(data.analytics_metrics);
    
    // Scope V0 Table
    renderScopeTable(data.scope_v0_table);
    
    // Out of Scope
    renderList('out-of-scope', data.out_of_scope || []);
    
    // Assumptions
    renderList('assumptions', data.assumptions || []);
    
    // Dependencies
    renderList('dependencies', data.dependencies || []);
    
    // Layer Details
    renderLayerDetails(data);
}

function renderUserFlow(userFlow) {
    if (!userFlow) {
        document.getElementById('user-flow-overview').innerHTML = '<div class="empty-state">No user flow data available</div>';
        return;
    }
    
    const overviewEl = document.getElementById('user-flow-overview');
    overviewEl.textContent = userFlow.overview || 'No overview available';
    
    const flowsEl = document.getElementById('primary-flows');
    if (userFlow.primary_flows && userFlow.primary_flows.length > 0) {
        flowsEl.innerHTML = userFlow.primary_flows.map(flow => `
            <div class="flow-item">
                <h3>${flow.flow_name}</h3>
                <div class="actor">Actor: ${flow.actor}</div>
                <div class="goal">Goal: ${flow.goal}</div>
                ${flow.steps && flow.steps.length > 0 ? `
                    <div class="steps">
                        <strong>Steps:</strong>
                        <ol>
                            ${flow.steps.map(step => `<li>${step}</li>`).join('')}
                        </ol>
                    </div>
                ` : ''}
            </div>
        `).join('');
    } else {
        flowsEl.innerHTML = '<div class="empty-state">No primary flows defined</div>';
    }
}

function renderBusinessRules(businessRules) {
    const el = document.getElementById('business-rules');
    if (businessRules?.rules && businessRules.rules.length > 0) {
        el.innerHTML = businessRules.rules.map(rule => `<li>${rule}</li>`).join('');
    } else {
        el.innerHTML = '<div class="empty-state">No business rules found</div>';
    }
}

function renderDataModel(dataModel) {
    const el = document.getElementById('data-model');
    if (!dataModel || !dataModel.entities || dataModel.entities.length === 0) {
        el.innerHTML = '<div class="empty-state">No data model information available</div>';
        return;
    }
    
    let html = '';
    
    // Entities
    dataModel.entities.forEach(entity => {
        html += `
            <div class="entity-card">
                <h3>${entity.name}</h3>
                ${entity.description ? `<p>${entity.description}</p>` : ''}
                ${entity.fields && entity.fields.length > 0 ? `
                    <div class="fields-list">
                        ${entity.fields.map(field => `
                            <div class="field-item">
                                <span class="field-name">${field.name}</span>
                                ${field.type ? `<span class="field-type">${field.type}</span>` : ''}
                                ${field.description ? `<span class="field-desc">${field.description}</span>` : ''}
                            </div>
                        `).join('')}
                    </div>
                ` : ''}
            </div>
        `;
    });
    
    // Relationships
    if (dataModel.relationships && dataModel.relationships.length > 0) {
        html += '<h3 style="margin-top: 20px; margin-bottom: 15px;">Relationships</h3>';
        dataModel.relationships.forEach(rel => {
            html += `
                <div class="relationship-item">
                    <strong>${rel.from_entity}</strong> 
                    ${rel.relationship_type || '→'} 
                    <strong>${rel.to_entity}</strong>
                    ${rel.description ? `<p style="margin-top: 8px; color: var(--text-secondary);">${rel.description}</p>` : ''}
                </div>
            `;
        });
    }
    
    el.innerHTML = html;
}

function renderSystemArchitecture(architecture) {
    const el = document.getElementById('system-architecture');
    if (!architecture) {
        el.innerHTML = '<div class="empty-state">No architecture information available</div>';
        return;
    }
    
    let html = '';
    
    // Components
    if (architecture.components && architecture.components.length > 0) {
        html += '<h3 style="margin-bottom: 15px;">Components</h3>';
        architecture.components.forEach(component => {
            html += `
                <div class="component-item">
                    <strong>${component.name}</strong>
                    ${component.type ? `<span style="color: var(--text-secondary); margin-left: 10px;">(${component.type})</span>` : ''}
                    ${component.description ? `<p style="margin-top: 8px;">${component.description}</p>` : ''}
                </div>
            `;
        });
    }
    
    // Data Flow
    if (architecture.data_flow && architecture.data_flow !== 'unknown') {
        html += `
            <div class="data-flow">
                <h3 style="margin-bottom: 10px;">Data Flow</h3>
                <p>${architecture.data_flow}</p>
            </div>
        `;
    }
    
    // Messaging
    if (architecture.messaging && architecture.messaging.length > 0) {
        html += '<h3 style="margin-top: 20px; margin-bottom: 15px;">Messaging</h3>';
        architecture.messaging.forEach(msg => {
            html += `<div class="component-item">${msg}</div>`;
        });
    }
    
    // Integrations
    if (architecture.integrations && architecture.integrations.length > 0) {
        html += '<h3 style="margin-top: 20px; margin-bottom: 15px;">Integrations</h3>';
        architecture.integrations.forEach(integration => {
            html += `
                <div class="component-item">
                    <strong>${integration.name}</strong>
                    ${integration.type ? `<span style="color: var(--text-secondary); margin-left: 10px;">(${integration.type})</span>` : ''}
                    ${integration.description ? `<p style="margin-top: 8px;">${integration.description}</p>` : ''}
                </div>
            `;
        });
    }
    
    if (!html) {
        html = '<div class="empty-state">No architecture information available</div>';
    }
    
    el.innerHTML = html;
}

function renderNotifications(notifications) {
    const el = document.getElementById('notifications');
    if (notifications?.notification_rules && notifications.notification_rules.length > 0) {
        el.innerHTML = notifications.notification_rules.map(rule => `
            <div class="notification-item">
                <div class="when">When: ${rule.when}</div>
                <div class="who">Who: ${rule.who}</div>
                ${rule.channel ? `<div class="channel">Channel: ${rule.channel}</div>` : ''}
                ${rule.description ? `<p style="margin-top: 8px;">${rule.description}</p>` : ''}
            </div>
        `).join('');
    } else {
        el.innerHTML = '<div class="empty-state">No notification rules found</div>';
    }
}

function renderRolesPermissions(rolesPermissions) {
    const el = document.getElementById('roles-permissions');
    if (rolesPermissions?.roles && rolesPermissions.roles.length > 0) {
        el.innerHTML = rolesPermissions.roles.map(role => `
            <div class="role-item">
                <h3>${role.role_name}</h3>
                ${role.description ? `<p style="margin-bottom: 10px;">${role.description}</p>` : ''}
                ${role.permissions && role.permissions.length > 0 ? `
                    <div>
                        <strong>Permissions:</strong>
                        <ul class="permissions-list">
                            ${role.permissions.map(perm => `<li>${perm}</li>`).join('')}
                        </ul>
                    </div>
                ` : ''}
            </div>
        `).join('');
    } else {
        el.innerHTML = '<div class="empty-state">No roles defined</div>';
    }
}

function renderRisksMitigations(risksMitigations) {
    const el = document.getElementById('risks-mitigations');
    if (risksMitigations?.risks && risksMitigations.risks.length > 0) {
        el.innerHTML = risksMitigations.risks.map(risk => `
            <div class="risk-item">
                <div class="risk">${risk.risk}</div>
                ${risk.severity ? `<div style="color: var(--text-secondary); margin-bottom: 8px;">Severity: ${risk.severity}</div>` : ''}
                ${risk.mitigation ? `<div class="mitigation"><strong>Mitigation:</strong> ${risk.mitigation}</div>` : ''}
            </div>
        `).join('');
    } else {
        el.innerHTML = '<div class="empty-state">No risks identified</div>';
    }
}

function renderAnalyticsMetrics(analyticsMetrics) {
    const el = document.getElementById('analytics-metrics');
    if (analyticsMetrics?.metrics && analyticsMetrics.metrics.length > 0) {
        el.innerHTML = analyticsMetrics.metrics.map(metric => `
            <div class="metric-item">
                <h3>${metric.metric_name}</h3>
                ${metric.description ? `<p>${metric.description}</p>` : ''}
                ${metric.measurement ? `<p style="color: var(--text-secondary); margin-top: 5px;"><strong>Measurement:</strong> ${metric.measurement}</p>` : ''}
            </div>
        `).join('');
    } else {
        el.innerHTML = '<div class="empty-state">No metrics defined</div>';
    }
}

function renderScopeTable(scopeTable) {
    const tbody = document.getElementById('scope-table-body');
    if (!scopeTable || scopeTable.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align: center; padding: 40px;">No scope items defined</td></tr>';
        return;
    }
    
    tbody.innerHTML = scopeTable.map(item => `
        <tr>
            <td>${item.module || '-'}</td>
            <td>${item.feature || '-'}</td>
            <td>
                <span class="priority-badge priority-${item.priority?.toLowerCase() || 'must'}">
                    ${item.priority || 'Must'}
                </span>
            </td>
            <td>
                <span class="complexity-badge complexity-${item.complexity?.toLowerCase() || 'med'}">
                    ${item.complexity || 'Med'}
                </span>
            </td>
        </tr>
    `).join('');
}

function renderList(id, items) {
    const el = document.getElementById(id);
    if (items && items.length > 0) {
        el.innerHTML = items.map(item => `<li>${item}</li>`).join('');
    } else {
        el.innerHTML = '<div class="empty-state">No items found</div>';
    }
}

function renderLayerDetails(data) {
    const layers = [
        { id: 'layer0', data: data.layer0, name: 'Layer 0: Transcript Understanding' },
        { id: 'layer1', data: data.layer1, name: 'Layer 1: Universal PRD Core' },
        { id: 'layer2', data: data.layer2, name: 'Layer 2: Domain Modules' },
        { id: 'layer3', data: data.layer3, name: 'Layer 3: Raw Features' },
        { id: 'layer4', data: data.layer4, name: 'Layer 4: User Stories' },
    ];
    
    layers.forEach(layer => {
        const el = document.getElementById(`${layer.id}-content`);
        if (el && layer.data) {
            el.textContent = JSON.stringify(layer.data, null, 2);
        }
    });
}

function toggleLayer(layerId) {
    const content = document.getElementById(layerId);
    const toggle = content.previousElementSibling;
    const icon = toggle.querySelector('.toggle-icon');
    
    if (content.classList.contains('collapsed')) {
        content.classList.remove('collapsed');
        icon.textContent = '▲';
    } else {
        content.classList.add('collapsed');
        icon.textContent = '▼';
    }
}

// Load analysis when page loads
window.addEventListener('DOMContentLoaded', loadAnalysis);


'use strict';

const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct = value => Math.max(0, Math.min(100, Number(value) || 0));
const statusClass = status => ['THREAT','CRITICAL','HIGH'].includes(status) ? 'danger' : ['QUEUED','STANDBY','MEDIUM','WARN'].includes(status) ? 'waiting' : ['ACTIVE','COMPLETED','CONTAINED','STABLE','SUCCESS'].includes(status) ? '' : 'neutral';
const status = value => `<span class="status ${statusClass(value)}">${esc(value)}</span>`;
const empty = text => `<div class="empty">${esc(text)}</div>`;
const bar = (label, value, color = '') => `<div><div class="bar-label"><span>${esc(label)}</span><span>${pct(value).toFixed(Number.isInteger(pct(value)) ? 0 : 1)}%</span></div><div class="track" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct(value)}"><div class="fill ${color}" style="width:${pct(value)}%"></div></div></div>`;
let world = null;
let busy = false;
let auto = false;
let selected = 'C2';
let history = [];
let allocationDirty = false;
let editingAgent = null;
let agentSaving = false;

async function api(url, options = {}) {
    const response = await fetch(url, { cache: 'no-store', ...options });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
    return data;
}
function notice(message, error = false) {
    $('notice').textContent = message;
    $('notice').classList.toggle('error', error);
}
function setIndicator(id, text, online) {
    const node = $(id);
    node.textContent = text;
    node.className = online ? 'online' : 'offline';
}
async function health() {
    try {
        const result = await api('/api/health');
        setIndicator('api-status', 'REST API: Online', result.api === 'Online');
        setIndicator('db-status', 'MongoDB: ' + result.database, result.database === 'Connected');
    } catch (error) {
        setIndicator('api-status', 'REST API: Check required', false);
        setIndicator('db-status', 'MongoDB: Unverified', false);
    }
}
function setAuto(enabled) {
    auto = enabled;
    $('auto').textContent = enabled ? 'Stop auto mode' : 'Start auto mode';
    $('auto').setAttribute('aria-pressed', String(enabled));
    $('auto').classList.toggle('danger-button', enabled);
}
function selectSector(id, focus = false) {
    if (!world?.sectors.some(s => s.id === id)) return;
    selected = id;
    $('sector').value = id;
    renderSectors();
    if (focus) window.sentinelGlobe?.focus(id);
}
function renderSectors() {
    for (const button of document.querySelectorAll('.map-node')) {
        const sector = world.sectors.find(s => s.id === button.dataset.sector);
        button.classList.toggle('danger', sector?.status === 'THREAT');
        button.classList.toggle('chosen', selected === sector?.id);
        button.setAttribute('aria-pressed', String(selected === sector?.id));
        if (sector) button.title = `${sector.name}: ${sector.status}`;
    }
    window.sentinelGlobe?.update(world.sectors, selected);
    $('sectors').innerHTML = world.sectors.map(s => `<button type="button" data-pick="${esc(s.id)}" class="${s.id === selected ? 'chosen' : ''}" aria-pressed="${s.id === selected}"><span>${esc(s.name)}</span>${status(s.status)}</button>`).join('');
}
function renderThreats() {
    if (!world) return;
    const filter = $('threat-filter').value;
    const list = world.threats.filter(t => filter === 'ALL' || t.status === filter).slice().reverse();
    $('threat-list').innerHTML = list.length ? list.map(t => `<tr><td>${esc(t.name)}</td><td>${esc(world.sectors.find(s => s.id === t.sectorId)?.name || t.sectorId)}</td><td>${status(t.severity)}</td><td>${status(t.status)}</td></tr>`).join('') : '<tr><td colspan="4" class="empty">No matching incidents.</td></tr>';
}
function renderMissions() {
    if (!world) return;
    const filter = $('mission-filter').value;
    const missions = world.missions.filter(m => filter === 'ALL' || (filter === 'OPEN' ? m.status !== 'COMPLETED' : m.status === 'COMPLETED')).slice().reverse();
    $('mission-list').innerHTML = missions.map(m => `<article class="mission"><div class="mission-head"><strong>${esc(m.name)}</strong>${status(m.status)}</div><small>OP-${esc(m.id.slice(0,8).toUpperCase())} · ${esc(world.sectors.find(s => s.id === m.sectorId)?.name || m.sectorId)} · ${esc(m.agentName || world.agents.find(a => a.id === m.agentId)?.name || 'Awaiting agent')}</small>${bar('Progress',m.progress,m.status === 'COMPLETED' ? 'green' : '')}</article>`).join('') || empty(filter === 'OPEN' ? 'No open missions. All systems clear.' : 'No matching missions.');
}
function renderLogs() {
    if (!world) return;
    const filter = $('log-filter').value;
    const list = world.logs.filter(l => filter === 'ALL' || l.level === filter);
    $('log-list').innerHTML = list.length ? list.map(l => `<div class="log-entry"><time>${esc(new Date(l.timestamp).toLocaleTimeString('en-GB'))}</time>${status(l.level)}<span>${esc(l.message)}</span></div>`).join('') : empty('No matching events.');
}
function renderChart() {
    const chart = $('chart');
    const width = Math.max(220, Math.round(chart.clientWidth || 440));
    const height = Math.max(75, Math.round(chart.clientHeight || 150));
    chart.setAttribute('viewBox', `0 0 ${width} ${height}`);
    const left = 35, right = width - 12, top = 8, bottom = height - 19;
    const x = i => history.length === 1 ? left : left + i * (right - left) / (history.length - 1);
    const y = value => bottom - pct(value) * (bottom - top) / 100;
    const grid = [0,25,50,75,100].map(v => `<path d="M${left} ${y(v)}H${right}" stroke="#315164" stroke-width=".6"/><text x="29" y="${y(v)+3}" text-anchor="end" font-size="10" fill="#9ab0bd">${v}%</text>`).join('');
    const line = (key,color) => `<polyline points="${history.map((h,i) => `${x(i)},${y(h[key])}`).join(' ')}" stroke="${color}" fill="none" stroke-width="2.3" stroke-linejoin="round"/>${history.map((h,i) => `<circle cx="${x(i)}" cy="${y(h[key])}" r="1.8" fill="${color}"/>`).join('')}`;
    $('chart').innerHTML = grid + line('stability','#54ddf4') + line('risk','#ff596a') + `<text x="${left}" y="${height-4}" font-size="10" fill="#9ab0bd">Earlier</text><text x="${right}" y="${height-4}" text-anchor="end" font-size="10" fill="#9ab0bd">Latest</text>`;
}
function agentGlyph(role) {
    const shapes = {'Reconnaissance':'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>','Threat Response':'<path d="M12 3 4 6v6c0 5 5 8 8 9 3-1 8-4 8-9V6Z M8 12l3 3 5-6"/>','Resource Management':'<path d="m12 3 9 5-9 5-9-5Z M3 12l9 5 9-5M3 16l9 5 9-5"/>','Predictive Analysis':'<path d="M3 20h18M5 16l5-6 4 3 5-8M16 5h3v3"/>'};
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[role] || shapes.Reconnaissance}</svg>`;
}
function render(data) {
    world = data;
    const active = data.agents.filter(a => a.status === 'ACTIVE').length;
    $('stability').textContent = pct(data.stability) + '%';
    $('risk').textContent = pct(data.risk) + '%';
    $('active-agents').textContent = `${active}/${data.agents.length}`;
    $('active-threats').textContent = data.threats.filter(t => t.status === 'ACTIVE').length;
    $('agent-count').textContent = `${active} ACTIVE`;
    $('open-missions').textContent = data.missions.filter(m => m.status !== 'COMPLETED').length;
    $('stability-ring').style.setProperty('--value', pct(data.stability) + '%');
    $('risk-ring').style.setProperty('--value', pct(data.risk) + '%');
    $('mission-count').textContent = `${data.missions.filter(m => m.status !== 'COMPLETED').length} OPEN`;
    if (!data.sectors.some(s => s.id === selected)) selected = data.sectors[0]?.id;
    $('sector').innerHTML = data.sectors.map(s => `<option value="${esc(s.id)}">${esc(s.name)} (${esc(s.id)})</option>`).join('');
    $('sector').value = selected;
    renderSectors();
    $('agent-list').innerHTML = data.agents.map(a => `<article class="agent"><div class="agent-icon">${agentGlyph(a.role)}</div><div><div class="agent-name">${esc(a.name)} ${status(a.status)}</div><small>${esc(a.role)} · ${esc(a.id)}</small></div><div class="agent-bars">${bar('Integrity',a.integrity,'green')}${bar('Energy',a.energy)}</div><button type="button" class="agent-manage" data-agent="${esc(a.id)}" ${a.status === 'ACTIVE' ? 'disabled title="Agent executing mission"' : ''}>Manage</button></article>`).join('') || empty('No agents configured.');
    renderMissions();
    const names = {cpu:'CPU usage',compute:'Compute usage',power:'Power available',bandwidth:'Bandwidth usage',storage:'Storage usage'};
    $('resource-list').innerHTML = Object.entries(names).map(([key,label]) => bar(label,data.resources[key],key === 'power' ? 'green' : '')).join('');
    renderThreats();
    renderLogs();
    history = data.telemetry || [{stability:data.stability,risk:data.risk}];
    const allocation = data.allocation?.compute ?? 100;
    $('compute-current').textContent = allocation + '%';
    if (!allocationDirty) {
        $('compute-limit').value = allocation;
        $('compute-value').textContent = allocation + '%';
    }
    renderChart();
    $('last-sync').textContent = 'Last sync: ' + new Date().toLocaleTimeString('en-GB');
}
async function refresh(action = null, body) {
    if (busy) return false;
    busy = true;
    $('tick').disabled = $('inject').disabled = $('apply-allocation').disabled = true;
    try {
        const options = action ? {method:'POST', ...(body ? {headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {})} : {};
        const data = await api('/api/world' + (action ? '/' + action : ''), options);
        if (action === 'allocation') allocationDirty = false;
        render(data);
        notice(action === 'agents' ? 'Agent configuration saved to MongoDB.' : action === 'incidents' ? 'Incident registered. Advance a cycle to assign an agent.' : action === 'tick' ? 'Simulation cycle executed. State saved to MongoDB.' : action === 'allocation' ? 'Compute allocation saved to MongoDB.' : 'Connected to simulation core.');
        return true;
    } catch (error) {
        setAuto(false);
        notice('Request failed: ' + error.message, true);
        if (action === 'agents') $('agent-error').textContent = error.message;
        return false;
    } finally {
        await health();
        busy = false;
        $('tick').disabled = $('inject').disabled = $('apply-allocation').disabled = !world;
    }
}
function openAgent(agent = null) {
    setAuto(false);
    editingAgent = agent?.id || null;
    $('agent-dialog-title').textContent = agent ? `Manage ${agent.name}` : 'New agent';
    $('agent-name').value = agent?.name || '';
    $('agent-role').value = agent?.role || 'Reconnaissance';
    $('agent-help').textContent = agent ? 'Disabled agents are excluded from autonomous assignment and do not recharge.' : 'New agents start at full energy and integrity.';
    $('save-agent').textContent = agent ? 'Save changes' : 'Register agent';
    $('toggle-agent').hidden = !agent;
    $('delete-agent').hidden = !agent;
    $('toggle-agent').textContent = agent?.status === 'DISABLED' ? 'Enable agent' : 'Disable agent';
    $('agent-error').textContent = '';
    if (location.hash !== '#agents') location.hash = 'agents';
    setView('agents');
    $('delete-confirm').hidden = true;
    $('agent-dialog').hidden = false;
    $('agent-name').focus();
}
async function saveAgent(operation) {
    if (agentSaving) return;
    if (busy) { $('agent-error').textContent = 'A simulation update is in progress. Try again.'; return; }
    agentSaving = true;
    $('agent-error').textContent = '';
    const buttons = $('agent-form').querySelectorAll('button');
    buttons.forEach(b => b.disabled = true);
    try {
        const ok = await refresh('agents',{operation,id:editingAgent,name:$('agent-name').value,role:$('agent-role').value});
        if (ok) closeAgent();
    } finally { agentSaving = false; buttons.forEach(b => b.disabled = false); }
}
$('new-agent').addEventListener('click', () => openAgent());
$('agent-list').addEventListener('click', event => {
    const button = event.target.closest('[data-agent]');
    const agent = button && world?.agents.find(a => a.id === button.dataset.agent);
    if (agent && agent.status !== 'ACTIVE') openAgent(agent);
});
function closeAgent() { $('agent-dialog').hidden = true; $('delete-confirm').hidden = true; $('new-agent').focus(); }
$('close-agent').addEventListener('click', closeAgent);
$('agent-form').addEventListener('submit', event => { event.preventDefault(); saveAgent(editingAgent ? 'edit' : 'create'); });
$('toggle-agent').addEventListener('click', () => {
    const agent = world?.agents.find(a => a.id === editingAgent);
    if (agent) saveAgent(agent.status === 'DISABLED' ? 'enable' : 'disable');
});
$('delete-agent').addEventListener('click', () => {
    $('delete-confirm').hidden = false; $('confirm-delete').focus();
});
$('confirm-delete').addEventListener('click', () => saveAgent('delete'));
$('cancel-delete').addEventListener('click', () => { $('delete-confirm').hidden = true; $('delete-agent').focus(); });
$('globe-canvas').addEventListener('sector-select', event => selectSector(event.detail));
for (const node of document.querySelectorAll('.map-node')) node.addEventListener('click', () => selectSector(node.dataset.sector));
$('sectors').addEventListener('click', event => { const button = event.target.closest('[data-pick]'); if (button) selectSector(button.dataset.pick, true); });
$('sector').addEventListener('change', event => selectSector(event.target.value, true));
$('threat-filter').addEventListener('change',renderThreats);
$('mission-filter').addEventListener('change',renderMissions);
$('compute-limit').addEventListener('input', () => { allocationDirty = true; $('compute-value').textContent = $('compute-limit').value + '%'; });
$('allocation-form').addEventListener('submit', event => { event.preventDefault(); refresh('allocation',{compute:Number($('compute-limit').value)}); });
$('log-filter').addEventListener('change',renderLogs);
$('incident-form').addEventListener('submit',event => {event.preventDefault(); refresh('incidents',{sectorId:$('sector').value,type:$('scenario').value});});
$('tick').addEventListener('click',() => refresh('tick'));
$('auto').addEventListener('click',() => { setAuto(!auto); if (auto) refresh('tick'); });
const views = {overview:['Command overview','Monitor sectors, deploy simulated agents and resolve fictional incidents.'],agents:['Agent management','Register agents and manage specializations and availability.'],missions:['Mission operations','Monitor active operations and review completed mission history.'],simulation:['Scenario control','Select a sector, inject a fictional incident and execute simulation cycles.'],threats:['Threat intelligence','Review active incidents and containment history.'],resources:['Resource allocation','Monitor simulated capacity and adjust compute allocation.'],analytics:['System telemetry','Review recorded system stability and risk.'],logs:['Audit trail','Inspect and filter persistent simulation events.']};
function setView(view) {
    if (!Object.hasOwn(views,view)) view='overview';
    const main=$('overview');
    main.dataset.view=view;
    $('page-title').textContent=views[view][0];
    $('page-description').textContent=views[view][1];
    if(view!=='agents') $('agent-dialog').hidden=true;
    for(const link of document.querySelectorAll('nav a[href^="#"]')){const active=link.hash==='#'+view;link.classList.toggle('selected',active);if(active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');}
    window.scrollTo(0,0);
}
window.addEventListener('hashchange',()=>setView(location.hash.slice(1)));
setView(location.hash.slice(1));
function clock() { $('clock').textContent = new Date().toLocaleTimeString('en-GB'); }
new ResizeObserver(() => { if (world && $('chart').clientWidth && $('chart').clientHeight) renderChart(); }).observe($('chart'));
clock(); setInterval(clock,1000);
setInterval(() => refresh(auto ? 'tick' : null),5000);
$('tick').disabled = $('inject').disabled = $('apply-allocation').disabled = true;
refresh();

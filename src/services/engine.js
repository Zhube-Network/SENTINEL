'use strict';
const { randomUUID } = require('crypto');

const scenarios = {
    OUTAGE: { name: 'Infrastructure outage', severity: 'CRITICAL', risk: 25, role: 'Threat Response' },
    OVERLOAD: { name: 'Resource overload', severity: 'HIGH', risk: 15, role: 'Resource Management' },
    ANOMALY: { name: 'Network anomaly', severity: 'MEDIUM', risk: 10, role: 'Reconnaissance' },
    DATA_INTEGRITY: { name: 'Data integrity fault', severity: 'HIGH', risk: 20, role: 'Predictive Analysis' }
};
function log(world, level, message) {
    world.logs.unshift({ level, message, timestamp: new Date() });
    world.logs = world.logs.slice(0, 100);
}
function prepare(world) {
    world.allocation ??= { compute: 100 };
    world.telemetry ??= [{ timestamp: new Date(), stability: world.stability, risk: world.risk }];
}
function record(world) {
    world.telemetry.push({ timestamp: new Date(), stability: world.stability, risk: world.risk });
    world.telemetry = world.telemetry.slice(-60);
}
function updateMetrics(world) {
    const threats = world.threats.filter(t => t.status === 'ACTIVE');
    const active = world.agents.filter(a => a.status === 'ACTIVE').length;
    world.risk = Math.min(100, threats.reduce((sum,t) => sum + t.risk, 0));
    world.stability = 100 - world.risk;
    world.resources.cpu = Math.min(100, 20 + active * 15);
    world.resources.compute = Math.min(world.allocation.compute, 15 + active * 18);
    world.resources.power = Math.max(0, 100 - active * 12);
    world.resources.bandwidth = Math.min(100, 10 + active * 12);
    world.resources.storage = Math.min(100, 5 + world.logs.length * 0.2);
    for (const sector of world.sectors) sector.status = threats.some(t => t.sectorId === sector.id) ? 'THREAT' : 'STABLE';
}
function badRequest(message) { const error = new Error(message); error.status = 400; throw error; }
function createIncident(world, sectorId, type) {
    prepare(world);
    const sector = world.sectors.find(s => s.id === sectorId);
    if (!sector || typeof type !== 'string' || !Object.hasOwn(scenarios,type)) badRequest('Invalid sector or incident type');
    const scenario = scenarios[type];
    const threat = { id: randomUUID(), name: scenario.name, type, sectorId, severity: scenario.severity, risk: scenario.risk, status: 'ACTIVE' };
    world.threats.push(threat);
    world.missions.push({ id: randomUUID(), name: `Resolve ${scenario.name}`, sectorId, threatId: threat.id, preferredRole: scenario.role, agentId: null, progress: 0, status: 'QUEUED' });
    log(world,'WARN',`${scenario.name} detected in ${sector.name}.`);
    updateMetrics(world); record(world);
}
function setAllocation(world, compute) {
    if (!Number.isInteger(compute) || compute < 25 || compute > 100) badRequest('Compute allocation must be an integer between 25 and 100');
    prepare(world);
    world.allocation.compute = compute;
    log(world,'INFO',`Operator set compute allocation to ${compute}%.`);
    updateMetrics(world); record(world);
}
function tick(world) {
    prepare(world);
    for (const agent of world.agents) if (agent.status === 'STANDBY') agent.energy = Math.min(100, agent.energy + 5);
    const queued = world.missions.filter(m => m.status === 'QUEUED');
    const priority = m => world.threats.find(t => t.id === m.threatId)?.risk || 0;
    queued.sort((a,b) => priority(b) - priority(a));
    for (const mission of queued) {
        const available = world.agents.filter(a => a.status === 'STANDBY' && a.energy >= 40).sort((a,b) => b.energy - a.energy);
        const role = mission.preferredRole || 'Threat Response';
        const agent = available.find(a => a.role === role) || available[0];
        if (!agent) continue;
        agent.status = 'ACTIVE'; mission.agentId = agent.id; mission.agentName = agent.name; mission.status = 'ACTIVE';
        log(world,'INFO',`${agent.name} assigned to ${mission.name}.`);
    }
    for (const mission of world.missions) {
        if (mission.status !== 'ACTIVE') continue;
        const agent = world.agents.find(a => a.id === mission.agentId);
        if (!agent) continue;
        const speed = Math.max(1, Math.round((agent.role === (mission.preferredRole || 'Threat Response') ? 35 : 25) * world.allocation.compute / 100));
        if (agent.energy < 10) {
            agent.status = 'STANDBY'; mission.status = 'QUEUED'; mission.agentId = null; delete mission.agentName;
            log(world,'WARN',`${agent.name} requires recharge; mission requeued.`);
            continue;
        }
        mission.progress = Math.min(100, mission.progress + speed); agent.energy -= 10;
        if (mission.progress === 100) {
            mission.status = 'COMPLETED'; agent.status = 'STANDBY';
            const threat = world.threats.find(t => t.id === mission.threatId);
            if (threat) threat.status = 'CONTAINED';
            log(world,'SUCCESS',`${agent.name} completed ${mission.name}.`);
        } else log(world,'INFO',`${agent.name}: mission ${mission.progress}% complete.`);
    }
    updateMetrics(world); record(world);
}
const roles = new Set(Object.values(scenarios).map(s => s.role));
function validateAgent(world, body, excludeId) {
    const name = typeof body.name === 'string' ? body.name.trim().toUpperCase() : '';
    if (!/^[A-Z0-9][A-Z0-9 _-]{1,23}$/.test(name)) badRequest('Agent name must be 2–24 letters, numbers, spaces, underscores or hyphens');
    if (!roles.has(body.role)) badRequest('Invalid agent role');
    if (world.agents.some(a => a.id !== excludeId && a.name.toUpperCase() === name)) badRequest('Agent name already exists');
    return { name, role: body.role };
}
function snapshotNames(world, agent) {
    for (const mission of world.missions) if (mission.agentId === agent.id && !mission.agentName) mission.agentName = agent.name;
}
function manageAgent(world, body) {
    prepare(world);
    if (body.operation === 'create') {
        if (world.agents.length >= 12) badRequest('Maximum of 12 agents reached');
        const details = validateAgent(world, body);
        const agent = { id: 'A-' + randomUUID().slice(0,8).toUpperCase(), ...details, status:'STANDBY', integrity:100, energy:100 };
        world.agents.push(agent);
        log(world,'INFO',`Operator registered agent ${agent.name} (${agent.role}).`);
    } else {
        const agent = world.agents.find(a => a.id === body.id);
        if (!agent) badRequest('Agent not found');
        if (agent.status === 'ACTIVE' || world.missions.some(m => m.status === 'ACTIVE' && m.agentId === agent.id)) {
            const error = new Error('Agent is executing a mission. Wait for completion before making changes.'); error.status = 409; throw error;
        }
        if (body.operation === 'edit') {
            const details = validateAgent(world, body, agent.id);
            snapshotNames(world, agent);
            log(world,'INFO',`Operator updated ${agent.name} to ${details.name} (${details.role}).`);
            Object.assign(agent,details);
        } else if (body.operation === 'disable' && agent.status === 'STANDBY') {
            agent.status = 'DISABLED'; log(world,'INFO',`Operator disabled ${agent.name}.`);
        } else if (body.operation === 'enable' && agent.status === 'DISABLED') {
            agent.status = 'STANDBY'; log(world,'INFO',`Operator enabled ${agent.name}.`);
        } else if (body.operation === 'delete') {
            if (world.agents.length <= 1) badRequest('At least one agent must remain registered');
            snapshotNames(world, agent);
            world.agents = world.agents.filter(a => a.id !== agent.id);
            log(world,'INFO',`Operator removed agent ${agent.name}.`);
        } else badRequest('Invalid agent operation for current status');
    }
    updateMetrics(world); record(world);
}
module.exports = { prepare, createIncident, setAllocation, tick, manageAgent };

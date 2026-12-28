
async function initializeWorld(db) {
    await db.collection('simulations').updateOne(
        { _id: 'main' },
        {
            $setOnInsert: {
                name: 'SENTINEL',
                mode: 'AUTONOMOUS',
                stability: 100,
                risk: 0,

                sectors: [
                    { id: 'A1', name: 'North America', status: 'STABLE' },
                    { id: 'B3', name: 'South America', status: 'STABLE' },
                    { id: 'C2', name: 'Europe', status: 'STABLE' },
                    { id: 'D4', name: 'Asia-Pacific', status: 'STABLE' },
                    { id: 'E5', name: 'Oceania', status: 'STABLE' }
                ],

                agents: [
                    {
                        id: 'A-01',
                        name: 'ORION',
                        role: 'Reconnaissance',
                        status: 'STANDBY',
                        integrity: 100,
                        energy: 100
                    },
                    {
                        id: 'A-02',
                        name: 'RAVEN',
                        role: 'Threat Response',
                        status: 'STANDBY',
                        integrity: 100,
                        energy: 100
                    },
                    {
                        id: 'A-03',
                        name: 'ATLAS',
                        role: 'Resource Management',
                        status: 'STANDBY',
                        integrity: 100,
                        energy: 100
                    },
                    {
                        id: 'A-04',
                        name: 'NOVA',
                        role: 'Predictive Analysis',
                        status: 'STANDBY',
                        integrity: 100,
                        energy: 100
                    }
                ],

                resources: {
                    cpu: 20,
                    compute: 15,
                    power: 100,
                    bandwidth: 10,
                    storage: 5
                },

                missions: [],
                threats: [],

                logs: [
                    {
                        level: 'INFO',
                        message: 'SENTINEL AI Core initialized.',
                        timestamp: new Date()
                    }
                ],

                createdAt: new Date()
            }
        },
        { upsert: true }
    );

    console.log('[SENTINEL] Simulation initialized');
}

module.exports = { initializeWorld };

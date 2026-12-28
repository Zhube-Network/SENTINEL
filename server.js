
require('dotenv').config();

const express = require('express');
const { MongoClient } = require('mongodb');
const path = require('path');
const { initializeWorld } = require('./src/services/world');

const app = express();
const PORT = process.env.PORT || 3000;
const client = new MongoClient(process.env.MONGODB_URI);

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', async (req, res) => {
    try {
        await client.db(process.env.DB_NAME).command({ ping: 1 });

        res.json({
            system: 'SENTINEL',
            version: '1.0.0',
            api: 'Online',
            database: 'Connected'
        });
    } catch (error) {
        res.status(503).json({
            database: 'Offline'
        });
    }
});

async function start() {
    await client.connect();
    console.log('[SENTINEL] MongoDB connected');

    const db = client.db(process.env.DB_NAME);

    await initializeWorld(db);

    app.use('/api/world', require('./src/routes/world')(db));

    app.listen(PORT, '127.0.0.1', () => {
        console.log(`[SENTINEL] http://localhost:${PORT}`);
    });
}

start().catch(error => {
    console.error(error);
    process.exit(1);
});

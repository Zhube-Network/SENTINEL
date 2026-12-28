'use strict';
const express = require('express');
const engine = require('../services/engine');
module.exports = function (db) {
    const router = express.Router();
    const collection = db.collection('simulations');
    let queue = Promise.resolve();
    function mutate(action) {
        const operation = queue.then(async () => {
            const world = await collection.findOne({ _id: 'main' });
            engine.prepare(world);
            action(world);
            await collection.replaceOne({ _id: 'main' }, world);
            return world;
        });
        queue = operation.catch(() => {});
        return operation;
    }
    function respond(action, status = 200) {
        return async (req,res) => {
            try { res.status(status).json(await mutate(world => action(world,req.body || {}))); }
            catch (error) { res.status(error.status || 500).json({error: error.status ? error.message : 'Simulation update failed'}); }
        };
    }
    router.get('/', async (req,res) => {
        try {
            const world = await collection.findOne({ _id: 'main' });
            engine.prepare(world);
            res.json(world);
        } catch { res.status(500).json({error:'Failed to retrieve simulation data'}); }
    });
    router.post('/incidents', respond((world,body) => engine.createIncident(world,body.sectorId,body.type),201));
    router.post('/tick', respond(world => engine.tick(world)));
    router.post('/allocation', respond((world,body) => engine.setAllocation(world,body.compute)));
    router.post('/agents', respond((world,body) => engine.manageAgent(world,body)));
    return router;
};

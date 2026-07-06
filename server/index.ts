import './env';
import { DBOS } from "@dbos-inc/dbos-sdk";
import { ensureSchema, clearEventLog } from '../harness/db';
import { subscribe, history } from '../harness/bus';

import express from "express";
import { createServer } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import { runAgentWorkflow } from "../harness/runtime";
import { runSupervisorWorkflow } from '../harness/supervisor';
import { EventType, type ClientMessage} from "@shared/events";

const PORT = Number(process.env.PORT ?? 8787);
async function main() {
    // Make sure the durable event log exists
    await ensureSchema()

    // Point the DBOS at the same Postgres databae for its checkpoint store then launch it.
    // launch() ALSO RECOVERS ANY workflow that were mid flight when the process last died, resuming them from their last compiled step.
    DBOS.setConfig({ name: "harness", systemDatabaseUrl: process.env.DATABASE_URL! });
    await DBOS.launch();

    const app = express();
    // const PORT = Number(process.env.PORT ?? 8787);
    app.use(( _req, res, next ) => {
        res.setHeader("Access-Control-Allow-Origin", "*");
        next()
    })

    app.get("/health", (_req, res) => {
        res.json({ ok: true })
    });
    
    // Clear the durable log. The inspector calls this then reloads.
    app.post("/api/clear", async (_req, res) => {
        await clearEventLog();
        res.json({ ok: true})
    })


    const server = createServer(app);
    const wss = new WebSocketServer({ server, path: "/ws"});
   
    // Broadcast every emitted event to all connected inspectors.
    subscribe((event) => {
        const data = JSON.stringify(event);
        for (const client of wss.clients) {
            if (client.readyState === client.OPEN) client.send(data);
        }
    });
    
    // When a client connects
    wss.on("connection", async (socket: WebSocket) => {
        // Register the message handler FIRST.
        // history() is now an async DB read, and the client sends submit_task the instant it connects.
        // If we awaited history() before attaching this listener, that first message would be lost.
        socket.on("message", async (raw) => {
            let message: ClientMessage;
            try {
                message = JSON.parse(raw.toString());
            } catch {
                // ignore anything that isnt valid JSON
                return;
            }

            if(message.type === "submit_task") {
                // Pick the runtime : single agent loop or the supervisor
                const workflow =
                    message.mode === "supervised" ? runSupervisorWorkflow : runAgentWorkflow;

                // Start the durable workflow in the background. It reports via the event stream and we dont wait for the result here
                await DBOS.startWorkflow(workflow)(message.input);
            }
        });

        // Replay the DURABLE timeline so a fresh inspector shows everything
        // including work that happened before a crash, and a workflow DBOS is currently recovering.
        for(const event of await history()) socket.send(JSON.stringify(event));
        
    });

    
    
    server.listen(PORT, () => {
        console.log(`Listening to port localhost:${PORT} (ws: /ws)`)
    })
    
}

main().catch(( error ) => {
    console.error("failed to start: ", error);
    process.exit(1);
})
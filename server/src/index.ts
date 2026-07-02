import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { loadServerConfig } from './config';
import { TestRoom } from './rooms/TestRoom';
import { RaceRoom } from './rooms/RaceRoom';

async function main(): Promise<void> {
  const config = loadServerConfig();

  const gameServer = new Server({
    transport: new WebSocketTransport({ pingInterval: 3000 }),
  });

  gameServer.define('test_room', TestRoom);
  gameServer.define('race_room', RaceRoom); // default patchRate = 50ms (20Hz)

  await gameServer.listen(config.port);
  console.log(`[multi-car] Colyseus server listening on ws://localhost:${config.port}`);
}

main().catch((error: unknown) => {
  console.error('[multi-car] Fatal error during server startup', error);
  process.exit(1);
});

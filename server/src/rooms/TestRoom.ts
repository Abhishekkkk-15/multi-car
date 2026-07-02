import { Room, Client } from '@colyseus/core';
import { Schema, type } from '@colyseus/schema';

class TestRoomState extends Schema {
  @type('number') playerCount = 0;
}

/**
 * Minimal Room verifying the Colyseus transport boots and accepts
 * connections end-to-end. Superseded by RaceRoom in Phase 7
 * (ARCHITECTURE.md §4/§8) — this room has no gameplay responsibility.
 */
export class TestRoom extends Room<TestRoomState> {
  override maxClients = 8;

  override onCreate(): void {
    this.setState(new TestRoomState());
  }

  override onJoin(client: Client): void {
    this.state.playerCount += 1;
    console.log(`[multi-car] client ${client.sessionId} joined test_room`);
  }

  override onLeave(client: Client): void {
    this.state.playerCount = Math.max(0, this.state.playerCount - 1);
    console.log(`[multi-car] client ${client.sessionId} left test_room`);
  }
}

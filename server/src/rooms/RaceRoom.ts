import { Room, Client } from '@colyseus/core';
import RAPIER from '@dimforge/rapier3d-compat';
import {
  SERVER_TICK_HZ,
  RECONNECTION_GRACE_SEC,
  MAX_PLAYERS_PER_ROOM,
  ClassicRaceRuleSet,
  type RaceContext,
  isValidNextCheckpoint,
  applyCheckpointCrossing,
  getTrackDefinition,
  getVehicleDefinition,
  type ClientInputMessage,
  type ClientCheckpointMessage,
  type ServerReconciliationAck,
} from '@multi-car/shared';
import { AuthorityWorld } from '../sim/AuthorityWorld';
import { RaceRoomState, PlayerSchema } from './schema/RaceRoomState';

const TICK_INTERVAL_MS = 1000 / SERVER_TICK_HZ;
const LOBBY_HOLD_MS = 1500;
const COUNTDOWN_MS = 3000;

interface JoinOptions {
  vehicleId?: string;
  displayName?: string;
}

export class RaceRoom extends Room<RaceRoomState> {
  override maxClients = MAX_PLAYERS_PER_ROOM;

  private authorityWorld!: AuthorityWorld;
  private ruleSet = new ClassicRaceRuleSet();
  private raceCtx!: RaceContext;

  private latestInputs = new Map<string, ClientInputMessage>();
  private checkpointProgress = new Map<string, { lastCheckpointOrderIndex: number; lapsCompleted: number }>();

  private physicsReady = false;
  private phaseElapsedMs = 0;

  /** Players who have disconnected but are within the reconnect window */
  private reconnecting = new Set<string>();

  override async onCreate(): Promise<void> {
    this.setState(new RaceRoomState());

    await RAPIER.init();
    this.authorityWorld = new AuthorityWorld();
    this.physicsReady = true;

    const track = getTrackDefinition(this.state.trackId);
    this.raceCtx = {
      track,
      vehicles: {},
      players: {},
      elapsedMs: 0,
      totalLaps: this.state.totalLaps,
    };

    this.onMessage('input', (client: Client, msg: ClientInputMessage) => {
      this.latestInputs.set(client.sessionId, msg);
    });

    this.onMessage('checkpoint', (client: Client, msg: ClientCheckpointMessage) => {
      this.handleCheckpointMessage(client.sessionId, msg);
    });

    this.setSimulationInterval((dtMs: number) => this.tick(dtMs), TICK_INTERVAL_MS);
  }

  override onJoin(client: Client, options: JoinOptions = {}): void {
    if (!this.physicsReady) return;

    const vehicleId = options.vehicleId ?? 'sports_concept_01';
    const displayName = options.displayName ?? `Player${this.clients.length}`;
    const gridIndex = this.state.players.size;

    const player = new PlayerSchema();
    player.sessionId = client.sessionId;
    player.vehicleId = vehicleId;
    player.displayName = displayName;
    this.state.players.set(client.sessionId, player);

    const vehicleDef = getVehicleDefinition(vehicleId);
    this.raceCtx.vehicles[client.sessionId] = vehicleDef;
    this.raceCtx.players[client.sessionId] = {
      playerId: client.sessionId,
      vehicleId,
      lapsCompleted: 0,
      lastCheckpointOrderIndex: -1,
      finished: false,
      nitroRemaining: vehicleDef.nitro.capacity,
    };

    this.checkpointProgress.set(client.sessionId, {
      lastCheckpointOrderIndex: -1,
      lapsCompleted: 0,
    });

    this.authorityWorld.addVehicle(client.sessionId, vehicleId, gridIndex);

    console.log(`[RaceRoom] ${displayName} (${client.sessionId}) joined — vehicle: ${vehicleId}`);
  }

  override async onLeave(client: Client, consented: boolean): Promise<void> {
    if (!consented) {
      this.reconnecting.add(client.sessionId);
      console.log(`[RaceRoom] ${client.sessionId} disconnected — holding seat for ${RECONNECTION_GRACE_SEC}s`);
      try {
        await this.allowReconnection(client, RECONNECTION_GRACE_SEC);
        this.reconnecting.delete(client.sessionId);
        console.log(`[RaceRoom] ${client.sessionId} reconnected`);
      } catch {
        // Grace window expired
        this.reconnecting.delete(client.sessionId);
        this.removePlayer(client.sessionId);
      }
    } else {
      this.removePlayer(client.sessionId);
    }
  }

  override onDispose(): void {
    this.authorityWorld?.free();
    console.log('[RaceRoom] disposed');
  }

  // ─── Private ───────────────────────────────────────────────────────────────

  private removePlayer(sessionId: string): void {
    this.state.players.delete(sessionId);
    this.authorityWorld.removeVehicle(sessionId);
    this.latestInputs.delete(sessionId);
    this.checkpointProgress.delete(sessionId);
    delete this.raceCtx.players[sessionId];
    delete this.raceCtx.vehicles[sessionId];
  }

  private tick(dtMs: number): void {
    if (!this.physicsReady) return;
    const phase = this.state.phase;

    this.phaseElapsedMs += dtMs;
    this.state.phaseElapsedMs = this.phaseElapsedMs;

    if (phase === 'lobby' && this.phaseElapsedMs >= LOBBY_HOLD_MS) {
      this.transitionTo('countdown');
      return;
    }

    if (phase === 'countdown' && this.phaseElapsedMs >= COUNTDOWN_MS) {
      this.ruleSet.onRaceStart(this.raceCtx);
      this.transitionTo('racing');
      return;
    }

    if (phase !== 'racing') return;

    // Step physics with latest inputs (blocks reconnecting players too)
    this.authorityWorld.step(this.latestInputs, dtMs);

    // Advance race clock
    this.ruleSet.onTick(this.raceCtx, dtMs);
    this.state.elapsedMs = this.raceCtx.elapsedMs;

    // Flush updated positions to Colyseus state + send reconciliation acks
    for (const [sessionId, player] of this.state.players) {
      const bodyState = this.authorityWorld.getBodyState(sessionId);
      if (!bodyState) continue;

      player.x = bodyState.x;
      player.y = bodyState.y;
      player.z = bodyState.z;
      player.qx = bodyState.qx;
      player.qy = bodyState.qy;
      player.qz = bodyState.qz;
      player.qw = bodyState.qw;

      // Compute race positions from standings
      const standings = this.ruleSet.computeStandings(this.raceCtx);
      for (const entry of standings) {
        const p = this.state.players.get(entry.playerId);
        if (p) p.racePosition = entry.position;
      }

      // Send reconciliation ack to this client
      const lastInput = this.latestInputs.get(sessionId);
      if (lastInput) {
        const ack: ServerReconciliationAck = {
          lastProcessedSequence: lastInput.sequence,
          serverTimestampMs: Date.now(),
          x: bodyState.x,
          y: bodyState.y,
          z: bodyState.z,
          qx: bodyState.qx,
          qy: bodyState.qy,
          qz: bodyState.qz,
          qw: bodyState.qw,
        };
        // Find the client with this sessionId and send ack
        const target = this.clients.find((c) => c.sessionId === sessionId);
        if (target && !this.reconnecting.has(sessionId)) {
          target.send('ack', ack);
        }
      }
    }

    // Check win condition
    if (this.ruleSet.checkWinCondition(this.raceCtx)) {
      this.transitionTo('results');
    }
  }

  private transitionTo(phase: string): void {
    this.state.phase = phase;
    this.phaseElapsedMs = 0;
    this.state.phaseElapsedMs = 0;
    console.log(`[RaceRoom] → ${phase}`);
  }

  private handleCheckpointMessage(sessionId: string, msg: ClientCheckpointMessage): void {
    if (this.state.phase !== 'racing') return;

    const track = this.raceCtx.track;
    const checkpoint = track.checkpoints.find((c) => c.id === msg.checkpointId);
    if (!checkpoint) return;

    const progress = this.checkpointProgress.get(sessionId);
    if (!progress) return;

    // Server-side sequential checkpoint validation (anti-cheat)
    if (!isValidNextCheckpoint(track, progress, checkpoint.id)) {
      console.warn(`[RaceRoom] Anti-cheat: ${sessionId} sent invalid checkpoint ${msg.checkpointId}`);
      return;
    }

    const nextProgress = applyCheckpointCrossing(progress, checkpoint, track.checkpoints.length);
    this.checkpointProgress.set(sessionId, nextProgress);

    // Update Colyseus state
    const playerSchema = this.state.players.get(sessionId);
    if (playerSchema) {
      playerSchema.lapsCompleted = nextProgress.lapsCompleted;
      playerSchema.lastCheckpointIndex = nextProgress.lastCheckpointOrderIndex;
    }

    // Update race context
    const racePlayer = this.raceCtx.players[sessionId];
    if (racePlayer) {
      racePlayer.lapsCompleted = nextProgress.lapsCompleted;
      racePlayer.lastCheckpointOrderIndex = nextProgress.lastCheckpointOrderIndex;
    }

    // Check if this player finished
    const isLapComplete = nextProgress.lapsCompleted > progress.lapsCompleted;
    if (isLapComplete) {
      this.ruleSet.onCheckpoint(this.raceCtx, sessionId, msg.checkpointId);
      const racePlayerNow = this.raceCtx.players[sessionId];
      if (racePlayerNow?.finished && playerSchema) {
        playerSchema.finished = true;
        playerSchema.finishTimeMs = this.raceCtx.elapsedMs;
      }
    }
  }
}

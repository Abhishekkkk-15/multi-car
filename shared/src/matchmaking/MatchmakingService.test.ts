import { describe, it, expect, beforeEach } from 'vitest';
import { MatchmakingService } from './MatchmakingService';

function makeEntry(playerId: string, mmr: number) {
  return { playerId, mmr, rd: 200, joinedAt: Date.now(), vehicleId: 'sports_concept_01' };
}

function make8(baseMmr: number) {
  return Array.from({ length: 8 }, (_, i) => makeEntry(`p${i}`, baseMmr + i * 10));
}

describe('MatchmakingService', () => {
  let svc: MatchmakingService;

  beforeEach(() => {
    svc = new MatchmakingService();
  });

  it('queues and dequeues players', () => {
    svc.enqueue(makeEntry('p1', 1500));
    expect(svc.size).toBe(1);
    svc.dequeue('p1');
    expect(svc.size).toBe(0);
  });

  it('does not queue the same player twice', () => {
    svc.enqueue(makeEntry('p1', 1500));
    svc.enqueue(makeEntry('p1', 1500));
    expect(svc.size).toBe(1);
  });

  it('forms a group of 8 players within skill band', () => {
    make8(1500).forEach((e) => svc.enqueue(e));
    const groups = svc.tryFormGroups();
    expect(groups).toHaveLength(1);
    expect(groups[0]!.entries).toHaveLength(8);
  });

  it('removes matched players from queue after forming group', () => {
    make8(1500).forEach((e) => svc.enqueue(e));
    svc.tryFormGroups();
    expect(svc.size).toBe(0);
  });

  it('does not form group with fewer than 8 players', () => {
    [makeEntry('p1', 1500), makeEntry('p2', 1500)].forEach((e) => svc.enqueue(e));
    const groups = svc.tryFormGroups();
    expect(groups).toHaveLength(0);
    expect(svc.size).toBe(2);
  });

  it('keeps players with very different MMR in separate groups', () => {
    // 8 bronze (1000) + 8 gold (1600) — should not form a mixed group (band is 200)
    const bronze = Array.from({ length: 8 }, (_, i) => makeEntry(`b${i}`, 1000 + i * 10));
    const gold   = Array.from({ length: 8 }, (_, i) => makeEntry(`g${i}`, 1600 + i * 10));
    [...bronze, ...gold].forEach((e) => svc.enqueue(e));
    const groups = svc.tryFormGroups();
    // Should produce 2 groups (one per skill band)
    expect(groups).toHaveLength(2);
  });

  it('widens skill band over time for long-waiting players', () => {
    // 4 players at 1000 and 4 at 1500 — normally would not match
    // But with a very long wait time, the band widens enough
    const longWait = Date.now() - 60_000; // 60s ago → +4 bands = 1000 extra MMR
    const oldPlayers = Array.from({ length: 4 }, (_, i) =>
      ({ playerId: `old${i}`, mmr: 1000, rd: 200, joinedAt: longWait, vehicleId: 'sports_concept_01' }),
    );
    const newPlayers = Array.from({ length: 4 }, (_, i) =>
      makeEntry(`new${i}`, 1500),
    );
    [...oldPlayers, ...newPlayers].forEach((e) => svc.enqueue(e));

    // 8 total, wide enough band after 60s
    const groups = svc.tryFormGroups();
    expect(groups).toHaveLength(1);
  });
});

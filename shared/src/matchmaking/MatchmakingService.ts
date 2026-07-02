/**
 * MatchmakingService — skill-band filtered queue skeleton.
 * In production this would live on the server. Here the queue logic is in
 * shared so it can be tested in isolation and swapped for a real service.
 */

export interface QueueEntry {
  playerId: string;
  mmr: number;
  rd: number;
  joinedAt: number;
  vehicleId: string;
}

export interface MatchGroup {
  entries: QueueEntry[];
}

const SKILL_BAND_MMR = 200;
const MAX_WAIT_MS = 15_000;
const ROOM_SIZE = 8;

export class MatchmakingService {
  private queue: QueueEntry[] = [];

  enqueue(entry: QueueEntry): void {
    if (!this.queue.find((e) => e.playerId === entry.playerId)) {
      this.queue.push(entry);
    }
  }

  dequeue(playerId: string): void {
    this.queue = this.queue.filter((e) => e.playerId !== playerId);
  }

  /**
   * Attempt to form groups. Called periodically (e.g., every 5s on the server).
   * Returns all groups ready to start; removes their entries from the queue.
   */
  tryFormGroups(nowMs = Date.now()): MatchGroup[] {
    const groups: MatchGroup[] = [];

    // Stable sort by MMR so we test each entry as a seed
    const sorted = [...this.queue].sort((a, b) => a.mmr - b.mmr);
    const used = new Set<string>();

    for (const seed of sorted) {
      if (used.has(seed.playerId)) continue;

      const waitMs = nowMs - seed.joinedAt;
      const effectiveBand = SKILL_BAND_MMR + Math.floor(waitMs / MAX_WAIT_MS) * SKILL_BAND_MMR;

      const eligible = sorted.filter(
        (e) => !used.has(e.playerId) && Math.abs(e.mmr - seed.mmr) <= effectiveBand,
      );

      if (eligible.length >= ROOM_SIZE) {
        const group = eligible.slice(0, ROOM_SIZE);
        groups.push({ entries: group });
        group.forEach((e) => used.add(e.playerId));
      }
    }

    // Remove matched players from queue
    const matchedIds = new Set(groups.flatMap((g) => g.entries.map((e) => e.playerId)));
    this.queue = this.queue.filter((e) => !matchedIds.has(e.playerId));

    return groups;
  }

  /** Returns the current queue snapshot (for testing/debug). */
  getQueue(): readonly QueueEntry[] {
    return this.queue;
  }

  get size(): number {
    return this.queue.length;
  }
}

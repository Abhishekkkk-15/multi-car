import { useState, useCallback, useEffect, useRef } from 'react';
import { NetworkClient, type RemotePlayerState } from './NetworkClient';
import type { ServerReconciliationAck } from '@multi-car/shared';

export type NetMode = 'offline' | 'connecting' | 'online' | 'error';

export interface NetworkHookState {
  mode: NetMode;
  roomId: string;
  error: string;
  remoteVehicles: RemotePlayerState[];
  serverPhase: string;
}

/**
 * Manages the NetworkClient lifecycle and exposes a stable ref for
 * in-frame input sending (avoiding React state churn on every frame).
 */
export function useNetwork(onAck: (ack: ServerReconciliationAck) => void) {
  const [mode, setMode] = useState<NetMode>('offline');
  const [roomId, setRoomId] = useState('');
  const [error, setError] = useState('');
  const [remoteVehicles, setRemoteVehicles] = useState<RemotePlayerState[]>([]);
  const [serverPhase, setServerPhase] = useState('lobby');

  const clientRef = useRef<NetworkClient | null>(null);

  const syncState = useCallback(() => {
    const c = clientRef.current;
    if (!c) return;
    setRemoteVehicles(Array.from(c.state.remoteVehicles.values()));
    setServerPhase(c.state.serverPhase);
    if (!c.state.connected) {
      setMode('offline');
      setRoomId('');
    }
  }, []);

  const createClient = useCallback(() => {
    if (clientRef.current) {
      clientRef.current.disconnect();
    }
    const nc = new NetworkClient();
    nc.onStateChange(syncState);
    nc.onReconciliationAck(onAck);
    clientRef.current = nc;
    return nc;
  }, [syncState, onAck]);

  const joinOrCreate = useCallback(
    async (vehicleId: string, displayName: string) => {
      setMode('connecting');
      setError('');
      try {
        const nc = createClient();
        await nc.joinOrCreate(vehicleId, displayName);
        setMode('online');
        setRoomId(nc.roomId);
      } catch (e) {
        setMode('error');
        setError(e instanceof Error ? e.message : 'Connection failed');
      }
    },
    [createClient],
  );

  const joinById = useCallback(
    async (id: string, vehicleId: string, displayName: string) => {
      setMode('connecting');
      setError('');
      try {
        const nc = createClient();
        await nc.joinById(id, vehicleId, displayName);
        setMode('online');
        setRoomId(nc.roomId);
      } catch (e) {
        setMode('error');
        setError(e instanceof Error ? e.message : `Room "${id}" not found`);
      }
    },
    [createClient],
  );

  const disconnect = useCallback(() => {
    clientRef.current?.disconnect();
    clientRef.current = null;
    setMode('offline');
    setRoomId('');
    setRemoteVehicles([]);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clientRef.current?.disconnect();
    };
  }, []);

  return {
    mode,
    roomId,
    error,
    remoteVehicles,
    serverPhase,
    clientRef,
    joinOrCreate,
    joinById,
    disconnect,
  };
}

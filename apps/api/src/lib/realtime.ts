import type { Server } from 'socket.io';
import { logger } from './logger';

// Holds the Socket.io server so services can push events without importing socket setup.
let io: Server | null = null;

export function setIo(server: Server): void {
  io = server;
}

export function getIo(): Server | null {
  return io;
}

export function emitToUser(userId: string, event: string, payload: unknown): void {
  try {
    io?.of('/chat').to(`user:${userId}`).emit(event, payload);
  } catch (err) {
    logger.warn({ err, event }, 'Realtime emit failed');
  }
}

export function emitToAgents(event: string, payload: unknown): void {
  try {
    io?.of('/agents').to('agents').emit(event, payload);
  } catch (err) {
    logger.warn({ err, event }, 'Realtime emit failed');
  }
}

export function emitToChat(sessionId: string, event: string, payload: unknown): void {
  try {
    io?.of('/chat').to(`chat:${sessionId}`).emit(event, payload);
    io?.of('/agents').to(`chat:${sessionId}`).emit(event, payload);
  } catch (err) {
    logger.warn({ err, event }, 'Realtime emit failed');
  }
}

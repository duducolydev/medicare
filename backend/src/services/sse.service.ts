import { Response } from 'express';

// Registre des connexions SSE actives : patientId → liste de réponses Express
const clients = new Map<string, Set<Response>>();

export function addSSEClient(patientId: string, res: Response): void {
  if (!clients.has(patientId)) clients.set(patientId, new Set());
  clients.get(patientId)!.add(res);
}

export function removeSSEClient(patientId: string, res: Response): void {
  const set = clients.get(patientId);
  if (!set) return;
  set.delete(res);
  if (set.size === 0) clients.delete(patientId);
}

export function emitToPatient(patientId: string, event: string, data: unknown): void {
  const set = clients.get(patientId);
  if (!set || set.size === 0) return;
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of set) {
    try { res.write(payload); }
    catch { set.delete(res); }
  }
}

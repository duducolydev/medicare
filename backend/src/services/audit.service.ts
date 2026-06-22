import { Request } from 'express';
import { AuditLog, AuditAction } from '../models/audit-log.model';

interface AuditParams {
  req:        Request;
  action:     AuditAction;
  resource:   string;
  resourceId?: string;
  details?:   string;
  success?:   boolean;
  userId?:    string;
  userEmail?: string;
  role?:      string;
}

export async function audit(params: AuditParams): Promise<void> {
  try {
    const ip        = (params.req.headers['x-forwarded-for'] as string)?.split(',')[0].trim()
                      || params.req.socket.remoteAddress
                      || 'unknown';
    const userAgent = params.req.headers['user-agent'];

    await AuditLog.create({
      userId:     params.userId    ?? params.req.user?.id,
      userEmail:  params.userEmail,
      role:       params.role      ?? params.req.user?.role,
      action:     params.action,
      resource:   params.resource,
      resourceId: params.resourceId,
      details:    params.details,
      ip,
      userAgent,
      success:    params.success ?? true,
    });
  } catch {
    // Ne jamais bloquer la requête principale sur un échec de log
  }
}

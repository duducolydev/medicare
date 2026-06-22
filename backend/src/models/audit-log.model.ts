import mongoose, { Document, Schema } from 'mongoose';

export type AuditAction =
  | 'LOGIN' | 'LOGIN_FAILED' | 'LOGOUT'
  | 'VIEW' | 'CREATE' | 'UPDATE' | 'DELETE' | 'DOWNLOAD'
  | '2FA_ENABLED' | '2FA_DISABLED' | 'PASSWORD_RESET';

export interface IAuditLog extends Document {
  userId?:    mongoose.Types.ObjectId;
  userEmail?: string;
  role?:      string;
  action:     AuditAction;
  resource:   string;
  resourceId?: string;
  details?:   string;
  ip:         string;
  userAgent?: string;
  success:    boolean;
  timestamp:  Date;
}

const auditLogSchema = new Schema<IAuditLog>({
  userId:     { type: Schema.Types.ObjectId, ref: 'User' },
  userEmail:  String,
  role:       String,
  action:     { type: String, required: true },
  resource:   { type: String, required: true },
  resourceId: String,
  details:    String,
  ip:         { type: String, required: true },
  userAgent:  String,
  success:    { type: Boolean, default: true },
  timestamp:  { type: Date, default: Date.now },
}, { versionKey: false });

auditLogSchema.index({ userId: 1, timestamp: -1 });
auditLogSchema.index({ resource: 1, timestamp: -1 });
auditLogSchema.index({ timestamp: -1 });

export const AuditLog = mongoose.model<IAuditLog>('AuditLog', auditLogSchema);

import mongoose, { Document, Schema } from 'mongoose';

export interface IPasswordResetToken extends Document {
  userId:    mongoose.Types.ObjectId;
  tokenHash: string;
  expiresAt: Date;
  usedAt?:   Date;
}

const schema = new Schema<IPasswordResetToken>({
  userId:    { type: Schema.Types.ObjectId, ref: 'User', required: true },
  tokenHash: { type: String, required: true },
  expiresAt: { type: Date, required: true },
  usedAt:    Date,
});

schema.index({ tokenHash: 1 });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const PasswordResetToken = mongoose.model<IPasswordResetToken>('PasswordResetToken', schema);

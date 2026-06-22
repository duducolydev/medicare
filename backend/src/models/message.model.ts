import { Schema, model, Document, Types } from 'mongoose';

export interface IMessage extends Document {
  conversation: Types.ObjectId;
  sender:       Types.ObjectId;
  content:      string;
  type:         'text' | 'file' | 'system';
  readBy:       { user: Types.ObjectId; readAt: Date }[];
  deleted:      boolean;
}

const schema = new Schema<IMessage>({
  conversation: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true },
  sender:       { type: Schema.Types.ObjectId, ref: 'User', required: true },
  content:      { type: String, required: true, trim: true, maxlength: 4000 },
  type:         { type: String, enum: ['text','file','system'], default: 'text' },
  readBy:       [{ user: { type: Schema.Types.ObjectId, ref: 'User' }, readAt: { type: Date } }],
  deleted:      { type: Boolean, default: false },
}, { timestamps: true });

schema.index({ conversation: 1, createdAt: -1 });

export const Message = model<IMessage>('Message', schema);

import { Schema, model, Document, Types } from 'mongoose';

export type ConversationType = 'direct' | 'group';

export interface IConversation extends Document {
  type:         ConversationType;
  name?:        string;
  participants: Types.ObjectId[];
  lastMessage?: Types.ObjectId;
  lastActivity: Date;
  createdBy:    Types.ObjectId;
}

const schema = new Schema<IConversation>({
  type:         { type: String, enum: ['direct','group'], default: 'direct' },
  name:         { type: String, trim: true },
  participants: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  lastMessage:  { type: Schema.Types.ObjectId, ref: 'Message' },
  lastActivity: { type: Date, default: Date.now },
  createdBy:    { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

schema.index({ participants: 1, lastActivity: -1 });

export const Conversation = model<IConversation>('Conversation', schema);

import mongoose, { Document, Schema } from 'mongoose';
import bcrypt from 'bcryptjs';

export type UserRole = 'admin' | 'doctor' | 'patient' | 'staff';

export interface IUser extends Document {
  email: string;
  password: string;
  role: UserRole;
  firstName: string;
  lastName: string;
  phone?: string;
  avatar?: string;
  isActive: boolean;
  lastLogin?: Date;
  mustChangePassword: boolean;
  /** Échecs de connexion consécutifs (remis à zéro après une réussite) */
  failedLoginAttempts: number;
  /** Compte verrouillé jusqu'à cette date après trop d'échecs */
  lockedUntil?: Date;
  roleRef?: mongoose.Types.ObjectId;
  twoFactorSecret?:  string;
  twoFactorEnabled:  boolean;
  position?:         string;
  driverLicense?:    { number: string; category: string; expiryDate: Date };
  fullName: string;
  comparePassword(candidate: string): Promise<boolean>;
}

const userSchema = new Schema<IUser>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, minlength: 8, select: false },
    role: { type: String, enum: ['admin', 'doctor', 'patient', 'staff'], required: true },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    phone: { type: String, trim: true },
    avatar: String,
    isActive: { type: Boolean, default: true },
    lastLogin: Date,
    mustChangePassword: { type: Boolean, default: false },
    failedLoginAttempts: { type: Number, default: 0, select: false },
    lockedUntil:         { type: Date,   select: false },
    roleRef: { type: Schema.Types.ObjectId, ref: 'Role' },
    twoFactorSecret:  { type: String, select: false },
    twoFactorEnabled: { type: Boolean, default: false },
    position:         { type: String, trim: true },
    driverLicense: {
      number:      { type: String, trim: true },
      category:    { type: String, trim: true },
      expiryDate:  { type: Date },
    },
  },
  { timestamps: true }
);

userSchema.virtual('fullName').get(function () {
  return `${this.firstName} ${this.lastName}`;
});

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.comparePassword = function (candidate: string) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.set('toJSON', {
  virtuals: true,
  transform: (_, ret) => { delete (ret as { password?: string }).password; return ret; },
});

export const User = mongoose.model<IUser>('User', userSchema);

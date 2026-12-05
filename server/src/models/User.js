import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    title: { type: String, default: 'Product Collaborator', trim: true },
    avatarColor: { type: String, default: '#7C3AED' },
    role: { type: String, enum: ['admin', 'member'], default: 'member' },
    resetPasswordTokenHash: { type: String, default: null },
    resetPasswordExpiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);

userSchema.methods.toSafeJSON = function () {
  return {
    _id: this._id,
    id: this._id,
    name: this.name,
    email: this.email,
    title: this.title,
    avatarColor: this.avatarColor,
    role: this.role,
    createdAt: this.createdAt,
  };
};

export const User = mongoose.model('User', userSchema);

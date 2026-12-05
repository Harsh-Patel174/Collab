import mongoose from 'mongoose';

/**
 * Safely encodes special characters in MongoDB credentials if the raw URI
 * contains an unencoded '@' inside the password portion.
 */
function normalizeMongoUri(rawUri) {
  if (!rawUri) return rawUri;
  const schemeEnd = rawUri.indexOf('://');
  if (schemeEnd === -1) return rawUri;

  const afterScheme = rawUri.slice(schemeEnd + 3);
  const firstSlash = afterScheme.indexOf('/');
  const authority = firstSlash === -1 ? afterScheme : afterScheme.slice(0, firstSlash);
  const rest = firstSlash === -1 ? '' : afterScheme.slice(firstSlash);

  const lastAt = authority.lastIndexOf('@');
  if (lastAt === -1) return rawUri;

  const userInfo = authority.slice(0, lastAt);
  const host = authority.slice(lastAt + 1);
  const colonIdx = userInfo.indexOf(':');
  if (colonIdx === -1) return rawUri;

  const username = userInfo.slice(0, colonIdx);
  const password = userInfo.slice(colonIdx + 1);
  const encodedPassword = password.includes('%40') ? password : encodeURIComponent(password);

  return `${rawUri.slice(0, schemeEnd + 3)}${username}:${encodedPassword}@${host}${rest}`;
}

export async function connectDB() {
  const uri = normalizeMongoUri(process.env.MONGODB_URI);
  if (!uri) {
    throw new Error('MONGODB_URI is not defined in environment variables.');
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 12000,
  });

  console.log(`MongoDB connected: ${mongoose.connection.host} / DB: ${mongoose.connection.name}`);
  return mongoose.connection;
}

import mongoose from 'mongoose';

let connecting: Promise<typeof mongoose> | null = null;

export async function connectDb(uri: string, log: (msg: string) => void = () => undefined): Promise<typeof mongoose> {
  if (!uri) throw new Error('MONGO_URI is required');
  if (mongoose.connection.readyState === 1) return mongoose;
  if (connecting) return connecting;

  mongoose.set('strictQuery', true);
  connecting = mongoose
    .connect(uri, { maxPoolSize: 20, serverSelectionTimeoutMS: 10_000, autoIndex: true })
    .then((m) => {
      log('MongoDB connected');
      return m;
    })
    .catch((err: unknown) => {
      connecting = null;
      throw err;
    });
  return connecting;
}

export async function disconnectDb(): Promise<void> {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  connecting = null;
}

export function isDbReady(): boolean {
  return mongoose.connection.readyState === 1;
}

export { mongoose };

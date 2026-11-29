import 'server-only';
import { neon } from '@neondatabase/serverless';

export function getSql() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is not set. Add your Neon connection string to the environment.');
  return neon(connectionString);
}

export function hasDatabaseConfig() {
  return Boolean(process.env.DATABASE_URL);
}

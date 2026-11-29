import { redirect } from 'next/navigation';
import AuthScreen from '@/components/AuthScreen';
import { hasDatabaseConfig, getSql } from '@/lib/db';
import { readSession } from '@/lib/session';

export const runtime = 'nodejs';

export default async function HomePage() {
  const session = await readSession();
  if (session) redirect('/workspace.html');

  let mode: 'login' | 'setup' | 'database' | 'migration' = 'database';
  if (hasDatabaseConfig() && process.env.AUTH_SECRET && process.env.AUTH_SECRET.length >= 32) {
    try {
      const sql = getSql();
      const [owner] = await sql`SELECT id FROM app_users WHERE id = 'owner' LIMIT 1`;
      mode = owner ? 'login' : process.env.SETUP_TOKEN && process.env.SETUP_TOKEN.length >= 24 ? 'setup' : 'database';
    } catch {
      mode = 'migration';
    }
  }
  return <AuthScreen mode={mode} />;
}

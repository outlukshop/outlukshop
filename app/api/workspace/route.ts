import { getSql } from '@/lib/db';
import { isSameOrigin, jsonError } from '@/lib/http';
import { readSession } from '@/lib/session';
import { isWorkspaceData, jsonBytes } from '@/lib/workspace';

export const runtime = 'nodejs';

export async function GET() {
  const user = await readSession();
  if (!user) return jsonError('Please sign in to open this workspace.', 401);
  try {
    const sql = getSql();
    const [row] = await sql`SELECT data, revision FROM owner_workspaces WHERE owner_id = ${user.id} LIMIT 1`;
    return Response.json({
      data: row?.data ?? null,
      revision: Number(row?.revision || 0),
      profile: { name: user.name, shopName: user.shopName }
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return jsonError('Could not load the Neon workspace. Check the database schema and connection.', 500);
  }
}

export async function PUT(request: Request) {
  if (!isSameOrigin(request)) return jsonError('This save request could not be verified.', 403);
  const user = await readSession();
  if (!user) return jsonError('Your sign-in session has ended. Sign in again.', 401);
  let body: { data?: unknown; revision?: unknown };
  try { body = await request.json(); } catch { return jsonError('The workspace data could not be read.'); }
  if (!isWorkspaceData(body.data)) return jsonError('The workspace format is not valid.');
  if (jsonBytes(body.data) > 2_000_000) return jsonError('This workspace is larger than the 2 MB save limit.');
  const revision = Number(body.revision);
  if (!Number.isInteger(revision) || revision < 0) return jsonError('Reload the workspace before saving again.', 409);

  try {
    const sql = getSql();
    const [row] = await sql`
      INSERT INTO owner_workspaces (owner_id, data, revision, updated_at)
      VALUES (${user.id}, ${JSON.stringify(body.data)}::jsonb, 1, NOW())
      ON CONFLICT (owner_id) DO UPDATE SET
        data = EXCLUDED.data,
        revision = owner_workspaces.revision + 1,
        updated_at = NOW()
      WHERE owner_workspaces.revision = ${revision}
      RETURNING revision
    `;
    if (!row) return jsonError('This workspace changed in another window or device. Reload the page to get the latest data, then try again.', 409);
    return Response.json({ revision: Number(row.revision), savedAt: new Date().toISOString() }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return jsonError('Could not save to Neon. Your current changes are still on screen; check the connection and try again.', 500);
  }
}

export type WorkspaceData = {
  settings: { shopName: string; ownerName: string; currency: string };
  inventory: unknown[];
  purchases: unknown[];
  expenses: unknown[];
  suppliers: unknown[];
  notes: unknown[];
  tasks: unknown[];
};

const listKeys = ['inventory', 'purchases', 'expenses', 'suppliers', 'notes', 'tasks'] as const;

export function isWorkspaceData(value: unknown): value is WorkspaceData {
  if (!value || typeof value !== 'object') return false;
  const data = value as Record<string, unknown>;
  if (!data.settings || typeof data.settings !== 'object') return false;
  const settings = data.settings as Record<string, unknown>;
  return typeof settings.shopName === 'string' && settings.shopName.length <= 100
    && typeof settings.ownerName === 'string' && settings.ownerName.length <= 100
    && typeof settings.currency === 'string' && settings.currency.length <= 3
    && listKeys.every(key => Array.isArray(data[key]));
}

export function jsonBytes(value: unknown) {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}

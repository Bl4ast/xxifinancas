import { CONFIG } from '../config.js';
let token = null;
export const configured = () => Boolean(CONFIG.GOOGLE_CLIENT_ID);
export const connected = () => Boolean(token);
export const signIn = () => new Promise((resolve, reject) => {
  google.accounts.oauth2.initTokenClient({
    client_id: CONFIG.GOOGLE_CLIENT_ID,
    scope: 'https://www.googleapis.com/auth/drive.appdata',
    callback: r => r.error ? reject(new Error(r.error)) : resolve(token = r.access_token),
    error_callback: e => reject(new Error(e.type))
  }).requestAccessToken();
});
async function call(url, options = {}) {
  const res = await fetch(`https://www.googleapis.com/${url}`, { ...options, headers: { Authorization: `Bearer ${token}`, ...options.headers } });
  if (res.status === 401) token = null;
  if (!res.ok) throw new Error(`Drive respondeu ${res.status}. Conecte novamente.`);
   const text = await res.text();
  return text.trim() ? JSON.parse(text) : null;
}
let fileId = null;
async function find() {
  if (fileId) return fileId;
  const q = encodeURIComponent(`name='${CONFIG.DRIVE_FILE}'`);
  const { files } = await call(`drive/v3/files?spaces=appDataFolder&q=${q}`);
  return fileId = files[0]?.id || null;
}
export async function load() {
  return await find() ? call(`drive/v3/files/${fileId}?alt=media`) : null;
}
export async function save(data) {
  if (!await find()) {
    const meta = { name: CONFIG.DRIVE_FILE, parents: ['appDataFolder'] };
    ({ id: fileId } = await call('drive/v3/files', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(meta) }));
  }
  await call(`upload/drive/v3/files/${fileId}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
}
export const signOut = () => { token = null; fileId = null; };

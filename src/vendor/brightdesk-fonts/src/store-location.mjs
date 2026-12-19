import os from 'node:os';
import path from 'node:path';

/** The folder shared by every Brightdesk application for this user. */
export function defaultStoreDir(platform = process.platform, env = process.env, home = os.homedir()) {
  if (env.BRIGHTDESK_FONT_STORE) return path.resolve(env.BRIGHTDESK_FONT_STORE);
  if (platform === 'win32') return path.join(env.LOCALAPPDATA || path.join(home, 'AppData', 'Local'), 'Brightdesk', 'Fonts');
  if (platform === 'darwin') return path.join(home, 'Library', 'Application Support', 'Brightdesk', 'Fonts');
  return path.join(env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'brightdesk', 'fonts-library');
}

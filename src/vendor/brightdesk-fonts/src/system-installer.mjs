import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const WINDOWS_KEY = 'HKCU\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Fonts';
const PREFIX = 'Brightdesk-';

function userFontDirectory(platform, env, home) {
  if (platform === 'linux') return path.join(env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'fonts', 'brightdesk');
  if (platform === 'darwin') return path.join(home, 'Library', 'Fonts');
  if (platform === 'win32') return path.join(env.LOCALAPPDATA || path.join(home, 'AppData', 'Local'), 'Microsoft', 'Windows', 'Fonts');
  throw new Error('Brightdesk Fonts: installing fonts is not supported on this operating system.');
}

/**
 * Install fonts for the current user only, so no administrator password is
 * needed. Files carry a Brightdesk- prefix and uninstalling only ever removes
 * those files.
 */
export function createSystemInstaller({
  platform = process.platform,
  env = process.env,
  home = os.homedir(),
  execute = (command, args) => run(command, args, { windowsHide: true, timeout: 60_000 })
} = {}) {
  const directory = userFontDirectory(platform, env, home);
  const target = face => path.join(directory, `${PREFIX}${face.faceId}.${face.format}`);
  const registryName = face => `${face.fullName} (Brightdesk ${face.faceId}) (${face.format === 'otf' ? 'OpenType' : 'TrueType'})`;

  async function refresh() {
    // macOS watches ~/Library/Fonts itself; Windows reads the registry value.
    if (platform !== 'linux') return;
    await execute('fc-cache', ['-f', directory]).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
  }

  async function uninstall(faces) {
    let removed = 0;
    for (const face of faces) {
      // reg.exe reports an error when the value is already gone; that is fine.
      if (platform === 'win32') await execute('reg.exe', ['delete', WINDOWS_KEY, '/v', registryName(face), '/f']).catch(() => {});
      await fs.unlink(target(face)).then(() => { removed += 1; }, error => {
        if (error.code !== 'ENOENT') throw error;
      });
    }
    if (removed) await refresh();
    return { removed };
  }

  return {
    directory,
    uninstall,

    async install(faces) {
      await fs.mkdir(directory, { recursive: true });
      try {
        for (const face of faces) {
          const destination = target(face);
          await fs.copyFile(face.path, destination + '.tmp');
          await fs.rename(destination + '.tmp', destination);
          if (platform === 'win32') {
            await execute('reg.exe', ['add', WINDOWS_KEY, '/v', registryName(face), '/t', 'REG_SZ', '/d', destination, '/f']);
          }
        }
        await refresh();
      } catch (error) {
        await uninstall(faces).catch(() => {});
        throw error;
      }
      return { installed: faces.length, directory };
    }
  };
}

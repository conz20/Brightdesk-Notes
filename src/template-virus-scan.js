"use strict";

/*
 * Asks the computer's own virus scanner to check one file, where Brightdesk can reach one without a network:
 * Microsoft Defender on Windows, ClamAV on Linux when it is installed. macOS has no scanner a program can call,
 * so there the result is "not scanned" and the other checks still apply. A clean result never means a file is
 * guaranteed free of viruses; it means the scanner found nothing it knows.
 */

const { execFile } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const SCAN_TIMEOUT_MS = 120_000;

function defenderPath(env = process.env) {
  const programFiles = env.ProgramFiles || "C:\\Program Files";
  const platformDir = path.win32.join(
    env.ProgramData || "C:\\ProgramData",
    "Microsoft",
    "Windows Defender",
    "Platform",
  );
  try {
    // Newer Defender versions keep the scanner under Platform\<version>\.
    const versions = fs
      .readdirSync(platformDir)
      .filter((name) => /^\d/.test(name))
      .sort()
      .reverse();
    for (const version of versions) {
      const candidate = path.win32.join(platformDir, version, "MpCmdRun.exe");
      if (fs.existsSync(candidate)) return candidate;
    }
  } catch {
    /* fall back to the fixed location */
  }
  return path.win32.join(programFiles, "Windows Defender", "MpCmdRun.exe");
}

function scannerFor(platform, env = process.env, exists = fs.existsSync) {
  if (platform === "win32") {
    const tool = defenderPath(env);
    if (!exists(tool)) return null;
    // -DisableRemediation: report only. Brightdesk moves the file to its own quarantine itself.
    return {
      name: "Microsoft Defender",
      command: tool,
      args: (file) => [
        "-Scan",
        "-ScanType",
        "3",
        "-File",
        file,
        "-DisableRemediation",
      ],
      clean: [0],
      found: [2],
    };
  }
  if (platform === "linux") {
    const tool = ["/usr/bin/clamscan", "/usr/local/bin/clamscan"].find(
      (candidate) => exists(candidate),
    );
    if (!tool) return null;
    return {
      name: "ClamAV",
      command: tool,
      args: (file) => ["--no-summary", "--stdout", file],
      clean: [0],
      found: [1],
    };
  }
  return null;
}

/**
 * @returns {Promise<{status: 'clean'|'found'|'not-scanned'|'failed', scanner: string|null, detail?: string}>}
 */
function scanFile(file, options = {}) {
  const scanner = scannerFor(
    options.platform || process.platform,
    options.env,
    options.exists,
  );
  if (!scanner)
    return Promise.resolve({ status: "not-scanned", scanner: null });
  const run = options.execFile || execFile;
  return new Promise((resolve) => {
    run(
      scanner.command,
      scanner.args(file),
      { timeout: SCAN_TIMEOUT_MS, windowsHide: true },
      (error, stdout) => {
        const code = error
          ? typeof error.code === "number"
            ? error.code
            : null
          : 0;
        if (scanner.clean.includes(code))
          return resolve({ status: "clean", scanner: scanner.name });
        if (scanner.found.includes(code)) {
          return resolve({
            status: "found",
            scanner: scanner.name,
            detail: String(stdout || "")
              .split(/\r?\n/)
              .find((line) => /found|threat/i.test(line))
              ?.slice(0, 200),
          });
        }
        resolve({ status: "failed", scanner: scanner.name });
      },
    );
  });
}

module.exports = { scanFile, scannerFor };

// Which printer is the default one of this computer, and whether each printer can print now.
// Electron no longer reports either, so the operating system is asked. Nothing here changes a printer.
import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const LIMITS = { timeout: 8000, maxBuffer: 4 * 1024 * 1024, windowsHide: true };
const MAX_PRINTERS = 500;

const WINDOWS_QUESTION = [
  "$ErrorActionPreference = 'Stop'",
  "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8",
  "ConvertTo-Json -Compress @(Get-CimInstance -ClassName Win32_Printer | Select-Object Name, Default, WorkOffline, PrinterStatus, PrinterState, ExtendedPrinterStatus, Capabilities)",
].join("; ");

// PRINTER_STATUS_PAUSED and PRINTER_STATUS_OFFLINE of the Windows print queue.
const QUEUE_PAUSED = 0x1;
const QUEUE_OFFLINE = 0x80;

const runSystemCommand = (command, args, options) => execFileAsync(command, args, options);
const unknown = () => ({ defaultName: null, printers: new Map() });

// CUPS on macOS and Linux: the answer of "lpstat -d -l -p -a" in plain English.
export function readCupsStates(output) {
  const answer = unknown();
  if (typeof output !== "string") return answer;
  let current = null;
  for (const line of output.split(/\r?\n/).slice(0, 50000)) {
    const preferred = /^system default destination: (\S+)$/.exec(line);
    if (preferred) {
      answer.defaultName = preferred[1];
      continue;
    }
    // A printer can be ready and still turn every new job away.
    const refusing = /^(\S+) not accepting requests/.exec(line);
    if (refusing) {
      if (answer.printers.has(refusing[1])) answer.printers.get(refusing[1]).state = "refusing";
      continue;
    }
    const printer = /^printer (\S+) (is idle|now printing|disabled)/.exec(line);
    if (printer) {
      if (answer.printers.size >= MAX_PRINTERS) break;
      const state = { "is idle": "ready", "now printing": "printing", disabled: "paused" }[printer[2]];
      current = { state, colour: null, twoSided: null };
      answer.printers.set(printer[1], current);
      continue;
    }
    if (current && /^\s+Alerts:.*\boffline/.test(line)) current.state = "offline";
  }
  return answer;
}

// Windows: Win32_Printer. A missing capability stays unknown, because not every driver lists them all.
export function readWindowsStates(output) {
  const answer = unknown();
  let list;
  try {
    list = JSON.parse(String(output).replace(/^\uFEFF/, ""));
  } catch {
    return answer;
  }
  for (const printer of (Array.isArray(list) ? list : [list]).slice(0, MAX_PRINTERS)) {
    if (typeof printer?.Name !== "string" || !printer.Name) continue;
    const can = Array.isArray(printer.Capabilities) ? printer.Capabilities : [];
    // PrinterStatus alone calls a paused printer "other" or even "idle". PrinterState holds the marks of the print queue itself.
    const marks = Number.isInteger(printer.PrinterState) ? printer.PrinterState : 0;
    const isPaused = (marks & QUEUE_PAUSED) !== 0 || printer.ExtendedPrinterStatus === 8;
    const isOffline = printer.WorkOffline === true || printer.PrinterStatus === 7 || (marks & QUEUE_OFFLINE) !== 0;
    const state = isOffline
      ? "offline"
      : isPaused
        ? "paused"
        : ({ 3: "ready", 4: "printing", 5: "printing", 6: "paused" }[printer.PrinterStatus] ?? null);
    answer.printers.set(printer.Name, {
      state,
      colour: can.includes(2) ? true : null,
      twoSided: can.includes(3) ? true : null,
    });
    if (printer.Default === true) answer.defaultName = printer.Name;
  }
  return answer;
}

export async function readPrinterStates({ platform = process.platform, env = process.env, runCommand = runSystemCommand } = {}) {
  try {
    if (platform === "win32") {
      const root = env.SystemRoot || "C:\\Windows";
      const shell = path.win32.join(root, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
      const { stdout } = await runCommand(shell, ["-NoProfile", "-NonInteractive", "-Command", WINDOWS_QUESTION], LIMITS);
      return readWindowsStates(stdout);
    }
    const { stdout } = await runCommand("lpstat", ["-d", "-l", "-p", "-a"], { ...LIMITS, env: { ...env, LC_ALL: "C", LANG: "C" } });
    return readCupsStates(stdout);
  } catch {
    // No print system, or it did not answer. The printers are still listed, without this extra information.
    return unknown();
  }
}

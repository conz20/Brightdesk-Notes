"use strict";

// Draws the picture behind the icons in the macOS install window, in the colours of this product's own icon.
// Run it again when the icon changes, and commit the two pictures it writes to installer/mac-window/.
//
// usage: electron scripts/make-mac-window.js [--preview=<picture to write>]
// --preview also draws the icons where Finder puts them, to look at the whole window without a Mac.

const { app, BrowserWindow } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const layout = require("../installer/mac-window/layout");

const root = path.join(__dirname, "..");
const icon = fs.readFileSync(path.join(root, layout.icon), "utf8");
const out = path.join(root, "installer/mac-window");
const preview = process.argv.find((item) => item.startsWith("--preview="))?.slice(10);

// The first three colours of every Brightdesk icon are its tile, from light to dark.
const [light, main, dark] = icon.match(/#[0-9a-f]{6}/gi);
const { productName, width, height, iconSize, program, applications } = layout;
const middle = (program.x + applications.x) / 2;
const reach = 46;
const [first, ...rest] = productName.split(" ");

const picture = (
  content,
) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width * 2}" height="${height * 2}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="paper" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="color-mix(in srgb, ${light} 16%, #fff)"/></linearGradient>
    <linearGradient id="band" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${light}"/><stop offset=".58" stop-color="${main}"/><stop offset="1" stop-color="${dark}"/></linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#paper)"/>
  <rect width="${width}" height="82" fill="url(#band)"/>
  <g font-family="Inter, 'Helvetica Neue', Arial, sans-serif">
    <text x="32" y="51" font-size="25" fill="#fff" font-weight="400" letter-spacing="-.3">${first} <tspan font-weight="700">${rest.join(" ")}</tspan></text>
    <text x="${width - 32}" y="50" font-size="13.5" fill="#fff" text-anchor="end" font-weight="500">Drag to Applications to install</text>
    <g fill="none" stroke="${main}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
      <path d="M${middle - reach} ${program.y}H${middle + reach}"/><path d="M${middle + reach - 17} ${program.y - 17}L${middle + reach} ${program.y}L${middle + reach - 17} ${program.y + 17}"/>
    </g>
    <rect x="32" y="${height - 74}" width="${width - 64}" height="50" rx="12" fill="#fff" stroke="${main}" stroke-opacity=".22"/>
    <text x="50" y="${height - 53}" font-size="12" font-weight="700" fill="${dark}">Opening it for the first time</text>
    <text x="50" y="${height - 36}" font-size="12" fill="#3b3b42">If macOS stops it, go to System Settings › Privacy &amp; Security and click Open Anyway.</text>
  </g>
  ${content}
</svg>`;

const inPreview = () => {
  const at = ({ x, y }) =>
    `x="${x - iconSize / 2}" y="${y - iconSize / 2}" width="${iconSize}" height="${iconSize}"`;
  const label = ({ x, y }, words) =>
    `<text x="${x}" y="${y + iconSize / 2 + 18}" font-size="13" text-anchor="middle" font-family="Inter, Arial, sans-serif" fill="#1f1f24">${words}</text>`;
  return `<image ${at(program)} href="data:image/svg+xml;base64,${Buffer.from(icon).toString("base64")}"/>${label(program, productName)}
    <rect ${at(applications)} rx="20" fill="#5fb0e8"/><text x="${applications.x}" y="${applications.y + 16}" font-size="46" font-weight="700" fill="#fff" text-anchor="middle" font-family="Arial">A</text>${label(applications, "Applications")}`;
};

app.disableHardwareAcceleration();
app.commandLine.appendSwitch("force-device-scale-factor", "1");
app
  .whenReady()
  .then(async () => {
    const window = new BrowserWindow({ width: width * 2, height: height * 2,
      useContentSize: true,
      frame: false,
      show: false,
      webPreferences: { offscreen: true },
    });
    const draw = async (content) => {
      const page = `<!doctype html><meta charset="utf-8"><style>*{margin:0}body{overflow:hidden}</style>${picture(content)}`;
      await window.loadURL(
        `data:text/html;base64,${Buffer.from(page).toString("base64")}`,
      );
      await window.webContents.executeJavaScript(
        "document.fonts.ready.then(() => new Promise(done => setTimeout(done, 200)))",
      );
      const image = await window.webContents.capturePage();
      const size = image.getSize();
      if (size.width !== width * 2 || size.height !== height * 2)
        throw new Error(`The picture is ${size.width} by ${size.height}. A larger screen is needed.`);
      return image;
    };
    fs.mkdirSync(out, { recursive: true });
    const image = await draw("");
    fs.writeFileSync(
      path.join(out, "background@2x.png"),
      image.toPNG(),
    );
    fs.writeFileSync(
      path.join(out, "background.png"),
      image
        .resize({ width, height, quality: "best" })
        .toPNG(),
    );
    if (preview)
      fs.writeFileSync(
        path.resolve(preview),
        (await draw(inPreview())).toPNG(),
      );
    app.quit();
  })
  .catch((error) => {
    console.error(error);
    app.exit(1);
  });

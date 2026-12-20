'use strict';

// Puts the Notes window at the right side of the screen, in front of other programs, and back where it was.
const WIDTH = 420;
const LEAST = [320, 400];

function sidePlace({ x, y, width, height }) {
  const across = Math.max(LEAST[0], Math.min(WIDTH, Math.round(width * 0.4)));
  return { x: x + width - across, y, width: across, height };
}

function createDock({ getWindow, screen }) {
  let before = null;
  return on => {
    const window = getWindow();
    if (!window || window.isDestroyed()) return false;
    if (on === true && !before) {
      before = {
        bounds: window.getNormalBounds(),
        large: window.isMaximized(),
        least: window.getMinimumSize()
      };
      const { workArea } = screen.getDisplayMatching(window.getBounds());
      if (window.isFullScreen()) window.setFullScreen(false);
      if (before.large) window.unmaximize();
      window.setMinimumSize(...LEAST);
      window.setBounds(sidePlace(workArea));
      window.setAlwaysOnTop(true);
    } else if (on !== true && before) {
      const { bounds, large, least } = before;
      before = null;
      window.setAlwaysOnTop(false);
      window.setMinimumSize(...least);
      window.setBounds(bounds);
      if (large) window.maximize();
    }
    return before !== null;
  };
}

module.exports = { createDock, sidePlace };

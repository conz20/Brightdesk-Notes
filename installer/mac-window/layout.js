'use strict';

// The macOS install window: where things are, and what scripts/make-mac-window.js draws behind them.
module.exports = Object.freeze({
  productName: 'Brightdesk Notes',
  icon: 'src/frame/product-icon.svg',
  width: 660,
  height: 420,
  iconSize: 120,
  program: Object.freeze({ x: 180, y: 202 }),
  applications: Object.freeze({ x: 480, y: 202 })
});

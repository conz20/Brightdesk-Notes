// The Table tools tab. It is shown while the cursor is in a table of the page.
(() => {
  'use strict';

  const COLOURS = [
    ['Yellow', '#fff2a8'],
    ['Green', '#c9f2cf'],
    ['Blue', '#cfe4ff'],
    ['Pink', '#ffd6e8'],
    ['Orange', '#ffe0bd'],
    ['None', '']
  ];
  const editor = () => $('notes-editor');
  let cell = null;

  /* ---------- where every cell stands, also when cells are merged ---------- */
  function mapOf(table) {
    const grid = [...table.rows].map(() => []);
    [...table.rows].forEach((row, top) => {
      let left = 0;
      for (const item of row.cells) {
        while (grid[top][left]) left++;
        const spot = {
          cell: item,
          top,
          left,
          bottom: Math.min(grid.length, top + item.rowSpan) - 1,
          right: left + item.colSpan - 1
        };
        for (let y = top; y <= spot.bottom; y++) for (let x = left; x <= spot.right; x++) grid[y][x] = spot;
      }
    });
    return grid;
  }
  const spotOf = (grid, item) => grid.flat().find(spot => spot?.cell === item);
  const widthOf = grid => Math.max(...grid.map(row => row.length));

  function blank(like) {
    const item = document.createElement(like?.tagName === 'TH' ? 'th' : 'td');
    item.append(document.createElement('br'));
    return item;
  }
  function span(item, name, count) {
    if (count > 1) item[name] = count;
    else item.removeAttribute(name);
  }
  // Puts a cell in a row at its place among the cells that start in that row.
  function putIn(table, grid, item, top, left) {
    const next = grid[top].find((spot, x) => x >= left && spot?.top === top && spot.left === x);
    if (next) next.cell.before(item);
    else table.rows[top].append(item);
  }

  function addRow(table, at) {
    const grid = mapOf(table);
    const row = document.createElement('tr');
    for (let x = 0; x < widthOf(grid); x++) {
      const above = grid[at - 1]?.[x];
      // A merged cell that goes on past this place grows instead.
      if (above && above === grid[at]?.[x]) {
        if (above.left === x) above.cell.rowSpan++;
      } else row.append(blank(null));
    }
    if (table.rows[at]) table.rows[at].before(row);
    else table.rows[table.rows.length - 1].after(row);
    return row;
  }

  function addColumn(table, at) {
    const grid = mapOf(table);
    const grown = new Set();
    grid.forEach((line, top) => {
      const before = line[at - 1];
      const after = line[at];
      if (before && before === after) {
        if (!grown.has(before)) before.cell.colSpan++;
        grown.add(before);
      } else putIn(table, grid, blank((after || before)?.cell), top, at);
    });
  }

  function removeRow(table, at) {
    if (table.rows.length === 1) return void table.remove();
    const grid = mapOf(table);
    for (const spot of new Set(grid[at])) {
      if (!spot || spot.top === spot.bottom) continue;
      span(spot.cell, 'rowSpan', spot.bottom - spot.top);
      if (spot.top === at) putIn(table, grid, spot.cell, at + 1, spot.left);
    }
    table.rows[at].remove();
  }

  function removeColumn(table, at) {
    const grid = mapOf(table);
    if (widthOf(grid) === 1) return void table.remove();
    for (const spot of new Set(grid.map(line => line[at]))) {
      if (!spot) continue;
      if (spot.left === spot.right) spot.cell.remove();
      else span(spot.cell, 'colSpan', spot.right - spot.left);
    }
  }

  // The cells in the selection, or the one with the cursor.
  function chosen() {
    const table = cell.closest('table');
    const selection = window.getSelection();
    if (selection.isCollapsed || !selection.rangeCount) return [cell];
    const range = selection.getRangeAt(0);
    const cells = [...table.rows].flatMap(row => [...row.cells]).filter(item => range.intersectsNode(item));
    return cells.length ? cells : [cell];
  }

  function merge(table) {
    const grid = mapOf(table);
    let spots = chosen().map(item => spotOf(grid, item));
    // With one cell, the one beside it joins.
    if (spots.length === 1) {
      const next = grid[spots[0].top][spots[0].right + 1];
      if (!next) return;
      spots.push(next);
    }
    const box = {};
    // A merged cell at the edge makes the box larger until every cell in it is whole.
    for (let size = 0; size !== spots.length;) {
      size = spots.length;
      box.top = Math.min(...spots.map(spot => spot.top));
      box.left = Math.min(...spots.map(spot => spot.left));
      box.bottom = Math.max(...spots.map(spot => spot.bottom));
      box.right = Math.max(...spots.map(spot => spot.right));
      spots = [...new Set(grid.slice(box.top, box.bottom + 1).flatMap(line => line.slice(box.left, box.right + 1)))].filter(Boolean);
    }
    const [first, ...others] = spots.map(spot => spot.cell);
    for (const other of others) {
      if (other.textContent.trim() || other.querySelector('hr, .notes-equation')) {
        if (first.textContent.trim()) first.append(document.createElement('br'));
        else first.replaceChildren();
        first.append(...other.childNodes);
      }
      other.remove();
    }
    span(first, 'colSpan', box.right - box.left + 1);
    span(first, 'rowSpan', box.bottom - box.top + 1);
    cell = first;
  }

  function split(table) {
    const grid = mapOf(table);
    const spot = spotOf(grid, cell);
    if (spot.top === spot.bottom && spot.left === spot.right) return;
    span(cell, 'colSpan', 1);
    span(cell, 'rowSpan', 1);
    for (let y = spot.top; y <= spot.bottom; y++) {
      const cells = Array.from({ length: spot.right - spot.left + (y === spot.top ? 0 : 1) }, () => blank(cell));
      if (y === spot.top) cell.after(...cells);
      else cells.forEach(item => putIn(table, grid, item, y, spot.right + 1));
    }
  }

  function sort(table, down) {
    if (table.querySelector('[rowspan], [colspan]')) {
      window.BrightdeskFrame.showMessage('Split the merged cells before sorting.');
      return false;
    }
    const rows = [...table.rows];
    const column = cell.cellIndex;
    const body = rows.filter(row => [...row.cells].some(item => item.tagName !== 'TH'));
    const words = row => row.cells[column]?.textContent.trim() || '';
    const { compare } = new Intl.Collator(undefined, {
      numeric: true,
      sensitivity: 'base'
    });
    const number = text => (/^[-+]?[\d,]*\.?\d+%?$/.test(text) ? Number.parseFloat(text.replaceAll(',', '')) : null);
    const places = body.map(row => {
      const mark = document.createComment('');
      row.before(mark);
      return mark;
    });
    body
      .sort((one, two) => {
        const [first, second] = [words(one), words(two)];
        // Empty cells stay at the end both ways.
        if (!first || !second) return Number(!first) - Number(!second);
        const [a, b] = [number(first), number(second)];
        const order = a !== null && b !== null ? a - b : compare(first, second);
        return down ? -order : order;
      })
      .forEach((row, index) => places[index].replaceWith(row));
    return true;
  }

  function toggleHeader(table) {
    const cells = [...table.rows[0].cells];
    const tag = cells.every(item => item.tagName === 'TH') ? 'td' : 'th';
    for (const item of cells) {
      const next = document.createElement(tag);
      for (const { name, value } of item.attributes) next.setAttribute(name, value);
      next.append(...item.childNodes);
      item.replaceWith(next);
      if (item === cell) cell = next;
    }
  }

  function saveAsCsv(table) {
    const rows = mapOf(table).map((line, y) => Array.from(line, (spot, x) => (spot && spot.top === y && spot.left === x ? spot.cell.innerText.trim() : '')));
    window.BrightdeskFrame.saveCsv(activeNotesPage().title, rows);
  }

  /* ---------- using them ---------- */
  function placeCursor(item) {
    if (!item?.isConnected) return;
    editor().focus();
    const selection = window.getSelection();
    selection.selectAllChildren(item);
    selection.collapseToEnd();
  }

  function change(action) {
    if (window.BrightdeskNotesPage.refuse()) return;
    const table = cell?.isConnected && cell.closest('table');
    if (!table || action(table, spotOf(mapOf(table), cell)) === false) return;
    saveActiveNotesPage();
    if (cell.isConnected) placeCursor(cell);
    else if (table.isConnected) placeCursor(table.rows[0].cells[0]);
    follow();
  }

  function addTab(toolbar) {
    const { group, large, stack, tool, menu } = window.BrightdeskFrame;
    const pair = (place, list) => {
      const column = stack(place);
      list.forEach(([icon, caption, action]) =>
        tool(column, {
          icon,
          caption,
          size: 'small',
          action: () => change(action)
        })
      );
    };
    const lines = group(toolbar, 'Rows and columns');
    pair(lines, [
      ['up', 'Row above', (table, spot) => void addRow(table, spot.top)],
      ['down', 'Row below', (table, spot) => void addRow(table, spot.bottom + 1)]
    ]);
    pair(lines, [
      ['columnAdd', 'Column left', (table, spot) => addColumn(table, spot.left)],
      ['columnAdd', 'Column right', (table, spot) => addColumn(table, spot.right + 1)]
    ]);
    pair(lines, [
      ['trash', 'Delete row', (table, spot) => removeRow(table, spot.top)],
      ['trash', 'Delete column', (table, spot) => removeColumn(table, spot.left)],
      ['trash', 'Delete table', table => table.remove()]
    ]);
    const cells = group(toolbar, 'Cells');
    large(cells, 'groupItems', 'Merge cells', () => change(merge));
    large(cells, 'grid', 'Split cell', () => change(split));
    large(
      cells,
      'fill',
      'Cell colour',
      button =>
        menu(
          button,
          'Cell colour',
          COLOURS.map(([caption, swatch]) => ({
            caption,
            swatch,
            pick: () =>
              change(() =>
                chosen().forEach(item => {
                  item.style.backgroundColor = swatch;
                })
              )
          }))
        ),
      { menu: true }
    );
    const whole = group(toolbar, 'Table');
    large(whole, 'table', 'Header row', () => change(toggleHeader));
    pair(whole, [
      ['sort', 'Sort A to Z', table => sort(table, false)],
      ['sort', 'Sort Z to A', table => sort(table, true)]
    ]);
    // Saving a copy changes nothing, so it also works on a locked page.
    large(whole, 'export', 'Save as CSV', () => cell?.isConnected && saveAsCsv(cell.closest('table')));
  }

  // Tab goes to the next cell, and from the last one to a new row.
  function onKey(event) {
    if (event.key !== 'Tab' || event.ctrlKey || event.metaKey || event.altKey || !cellAtCursor()) return;
    event.preventDefault();
    cell = cellAtCursor();
    const table = cell.closest('table');
    const cells = [...table.rows].flatMap(row => [...row.cells]);
    const next = cells[cells.indexOf(cell) + (event.shiftKey ? -1 : 1)];
    if (next) return placeCursor(next);
    if (!event.shiftKey && !window.BrightdeskNotesPage.refuse()) {
      const row = addRow(table, table.rows.length);
      saveActiveNotesPage();
      placeCursor(row.cells[0]);
    }
  }

  function cellAtCursor() {
    const node = window.getSelection().focusNode;
    const element = node?.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    const found = element?.closest?.('td, th');
    return found && editor().contains(found) && !found.closest('.notes-part-view') ? found : null;
  }

  // Shows the tab when the cursor comes into a table, and takes it away when it leaves.
  let shown = false;
  const isOpen = () => Boolean(cell?.isConnected);
  function follow() {
    const node = window.getSelection().focusNode;
    if (node && editor().contains(node)) cell = cellAtCursor();
    if (isOpen() === shown) return;
    shown = isOpen();
    if (!shown && state.ribbonTab === 'table') {
      state.ribbonTab = 'home';
      renderToolbar();
    } else renderRibbonTabs();
  }

  function start() {
    document.addEventListener('selectionchange', follow);
    editor().addEventListener('keydown', onKey);
  }

  window.BrightdeskNotesTableTools = Object.freeze({
    start,
    follow,
    addTab,
    isOpen
  });
})();

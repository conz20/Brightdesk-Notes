import { createDropDown } from './popup.mjs';
import { el } from './shared.mjs';
import { applyStyles } from './styles.mjs';

let nextSizeId = 0;

/**
 * The size box that sits beside the font box: a drop-down list to scroll
 * through, or type a size from the list. `choices` is [{ value, text }].
 */
export function mountSizePicker(root, { choices, value = '', label = 'Font size', onChange = () => {} }) {
  applyStyles();
  const id = `bd-size-${(nextSizeId += 1)}`;
  let items = choices;
  let shown = value;
  let active = -1;
  let readout = '';
  const textOf = wanted => items.find(item => item.value === wanted)?.text ?? (wanted || readout);

  const list = el('div', { class: 'bd-size-list', role: 'listbox', id: `${id}-list`, 'aria-label': `${label} list` });
  const message = el('p', { class: 'bd-picker-message', role: 'status' });
  const input = el('input', {
    class: 'bd-input',
    id,
    type: 'text',
    inputmode: 'decimal',
    role: 'combobox',
    autocomplete: 'off',
    spellcheck: 'false',
    value: textOf(shown),
    'aria-expanded': 'false',
    'aria-controls': `${id}-list`,
    'aria-autocomplete': 'list',
    onfocus: () => input.select(),
    onclick: () => open(),
    oninput: () => {
      open();
      message.textContent = '';
      const typed = input.value.trim();
      const match = items.findIndex(item => item.text === typed);
      mark(match >= 0 ? match : items.findIndex(item => typed && item.text.startsWith(typed)));
    },
    onkeydown
  });
  const drop = createDropDown({
    input,
    label,
    content: [list, message],
    className: 'bd-size-popup',
    onOpen: open,
    onClose: () => {
      message.textContent = '';
      input.value = textOf(shown);
    }
  });

  function mark(index) {
    active = index;
    [...list.children].forEach((row, at) => row.setAttribute('aria-selected', String(at === index)));
    const row = list.children[index];
    if (!row) {
      input.removeAttribute('aria-activedescendant');
      return;
    }
    row.scrollIntoView({ block: 'nearest' });
    input.setAttribute('aria-activedescendant', row.id);
  }

  function open() {
    if (drop.isOpen()) return;
    list.replaceChildren(
      ...items.map((item, index) => el('div', { class: 'bd-size-row', role: 'option', id: `${id}-${index}`, text: item.text, onclick: () => choose(item) }))
    );
    drop.show();
    drop.place();
    mark(items.findIndex(item => item.value === shown || (!shown && item.text === readout)));
  }

  function choose(item) {
    shown = item.value;
    drop.close();
    onChange(item.value);
  }

  function onkeydown(event) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (event.key === 'Escape') {
      if (drop.isOpen()) {
        event.preventDefault();
        event.stopPropagation();
      }
      drop.close();
    } else if (event.key === 'Tab') drop.close();
    else if (step) {
      event.preventDefault();
      if (!drop.isOpen()) open();
      else mark(Math.max(0, Math.min(items.length - 1, active + step)));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (drop.isOpen() && items[active]) choose(items[active]);
      // A typed size that is not in the list would otherwise do nothing at all.
      else if (input.value.trim()) message.textContent = 'Choose a size from the list.';
    }
  }

  root.replaceChildren(drop.wrapper);
  return {
    get value() {
      return shown;
    },
    /** `text` is shown when no listed size is chosen, such as the size at the cursor. */
    setValue(next, nextChoices = items, text = '') {
      items = nextChoices;
      readout = text;
      shown = next;
      if (!drop.isOpen()) input.value = textOf(shown);
    },
    setDisabled: drop.setDisabled,
    destroy() {
      drop.close();
      drop.wrapper.remove();
    }
  };
}

import { el } from './shared.mjs';

const GAP = 4;

/**
 * A toolbar box with a drop-down arrow and a list under it. The list is a
 * popover, so a toolbar that clips its contents cannot cut it off.
 */
export function createDropDown({ input, label, content, className = '', onOpen, onClose }) {
  const popup = el('div', { class: `bd-picker-popup ${className}`, popover: 'manual' }, content);
  const arrow = el('button', {
    class: 'bd-picker-arrow',
    type: 'button',
    tabindex: -1,
    'aria-label': `Show ${label.toLocaleLowerCase('en')} list`,
    // The arrow is for the mouse. From the keyboard, the box itself opens the list with the down arrow.
    onmousedown: event => event.preventDefault(),
    onclick: () => {
      if (isOpen()) close();
      else {
        input.focus();
        onOpen();
      }
    }
  });
  const wrapper = el('div', { class: 'bd-type bd-picker' }, el('label', { class: 'bd-visually-hidden', for: input.id, text: label }), input, arrow, popup);
  const isOpen = () => popup.matches(':popover-open');

  function place() {
    const box = input.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = popup;
    const below = box.bottom + GAP;
    popup.style.top = `${Math.max(GAP, below + height > innerHeight && box.top - GAP - height > 0 ? box.top - GAP - height : below)}px`;
    popup.style.left = `${Math.max(GAP, Math.min(box.left, innerWidth - width - GAP))}px`;
  }

  const outside = event => {
    if (!wrapper.contains(event.target)) close();
  };
  const moved = event => {
    if (!popup.contains(event.target) && !input.contains(event.target)) close();
  };
  function listen(method) {
    document[method]('pointerdown', outside, true);
    document[method]('scroll', moved, true);
    window[method]('resize', close);
  }

  function show() {
    if (!isOpen()) {
      popup.showPopover();
      listen('addEventListener');
    }
    input.setAttribute('aria-expanded', 'true');
  }

  function close() {
    listen('removeEventListener');
    if (popup.isConnected && isOpen()) popup.hidePopover();
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    onClose();
  }

  popup.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    close();
    input.focus();
  });
  wrapper.addEventListener('focusout', event => {
    if (event.relatedTarget && isOpen() && !wrapper.contains(event.relatedTarget)) close();
  });

  return {
    wrapper,
    isOpen,
    place,
    show,
    close,
    setDisabled(disabled) {
      input.disabled = disabled;
      arrow.disabled = disabled;
    }
  };
}

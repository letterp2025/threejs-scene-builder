import { $ } from './ui.js';

const tabs = [...document.querySelectorAll('[role=tab]')];

export function showTab(panel) {
  for (const tab of tabs) {
    const id = tab.getAttribute('aria-controls');
    const active = id === panel;
    $(id).hidden = !active;
    tab.tabIndex = active ? 0 : -1;
    tab.setAttribute('aria-selected', String(active));
  }
}

export function initNavigation() {
  showTab('library');
  tabs.forEach((tab, index) => {
    tab.onclick = () => showTab(tab.getAttribute('aria-controls'));
    tab.onkeydown = event => {
      const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
      if (next == null) return;
      event.preventDefault();
      const target = tabs[(next + tabs.length) % tabs.length];
      target.click();
      target.focus();
    };
  });

  const menu = $('commands');
  menu.addEventListener('toggle', () => {
    if (menu.matches(':popover-open')) menu.querySelector('button:enabled').focus();
  });
  menu.addEventListener('click', event => {
    if (event.target.closest('button')) menu.hidePopover();
  }, true);
  menu.onkeydown = event => {
    const options = [...menu.querySelectorAll('button:enabled')];
    const index = options.indexOf(document.activeElement);
    const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: options.length - 1 }[event.key];
    if (next == null) return;
    event.preventDefault();
    options[(next + options.length) % options.length].focus();
  };
}

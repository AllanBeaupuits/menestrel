// Le menu d'un document, par son bouton « ⋯ » ou d'un clic droit.

import { t } from '../shared/i18n';
import { pageOf, type Item } from './library';

/** Branche le menu d'une carte. */
export function offerActions(card: HTMLElement, item: Item, withdraw: (item: Item) => void): void {
  const get = <T extends HTMLElement>(name: string) => card.querySelector<T>(name)!;
  const button = get<HTMLButtonElement>('.actions');
  const menu = get('.menu');
  const choices = [...menu.querySelectorAll('button')];
  button.ariaLabel = t(`Actions pour ${item.title}`, `Actions for ${item.title}`);
  button.popoverTargetElement = menu;

  const choose = (name: string, run: () => void) => {
    get(name).onclick = () => {
      menu.hidePopover();
      run();
    };
  };
  choose('.ecouter', () => location.assign(`${pageOf(item)}&lire`));
  choose('.retirer', () => withdraw(item));

  card.oncontextmenu = (event) => {
    event.preventDefault();
    if (menu.contains(event.target as Node)) return;
    menu.showPopover();
    // Le menu passe sous le pointeur : sinon, relâcher le bouton de la souris le refermerait.
    const left = Math.min(event.clientX - 4, innerWidth - menu.offsetWidth - 8);
    const top = Math.min(event.clientY - 4, innerHeight - menu.offsetHeight - 8);
    menu.style.cssText = `position-area: none; margin: 0; left: ${left}px; top: ${top}px`;
  };
  menu.onbeforetoggle = (event) => {
    if (event.newState === 'closed') menu.removeAttribute('style');
  };
  menu.onkeydown = (event) => {
    const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!by) return;
    event.preventDefault();
    const at = choices.indexOf(document.activeElement as HTMLButtonElement);
    choices.at((at + by) % choices.length)!.focus();
  };
}

addEventListener('scroll', () => document.querySelector<HTMLElement>('.menu:popover-open')?.hidePopover());

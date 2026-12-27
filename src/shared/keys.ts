/** Les pages sont écrites avec les touches du Mac : ailleurs, on affiche celles du clavier utilisé. */
export function showLocalKeys(): void {
  if (/mac/i.test(navigator.platform)) return;
  const local = (text: string) => text.replaceAll('⌥', 'Alt').replaceAll('⌘', 'Ctrl');
  for (const key of document.querySelectorAll('kbd')) key.textContent = local(key.textContent ?? '');
  for (const element of document.querySelectorAll<HTMLElement>('[title]')) element.title = local(element.title);
}

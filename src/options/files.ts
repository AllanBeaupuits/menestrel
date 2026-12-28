// Les trois fichiers de la voix française, déposés ensemble ou l'un après l'autre.

import { fileName, importFiles, type VoiceFiles } from '../shared/models';

const list = new Intl.ListFormat('fr');

/** `zone` : là où on peut les déposer. `fail` affiche une erreur, ou l'efface avec un texte vide. */
export function receiveVoice(zone: HTMLElement, done: () => void, fail: (text: string) => void): void {
  let found: VoiceFiles = {};
  const show = () => {
    for (const row of document.querySelectorAll<HTMLElement>('[data-fichier]')) row.classList.toggle('recu', row.dataset.fichier! in found);
  };

  async function take(files: File[]): Promise<void> {
    if (!files.length) return;
    fail('');
    const before = Object.keys(found).length;
    try {
      const missing = await importFiles('fr', files, found);
      show();
      if (missing.length) {
        if (Object.keys(found).length === before) fail(`Ce n’est pas un fichier de la voix. Il manque encore ${list.format(missing.map(fileName))}.`);
        return;
      }
      done();
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error));
    }
    found = {};
  }

  const input = document.querySelector<HTMLInputElement>('#fichiers')!;
  document.querySelector<HTMLElement>('#choisir')!.onclick = () => input.click();
  input.onchange = async () => {
    await take([...(input.files ?? [])]);
    input.value = '';
  };
  zone.addEventListener('dragover', (event) => {
    event.preventDefault();
    zone.classList.add('survol');
  });
  zone.addEventListener('dragleave', (event) => {
    if (!zone.contains(event.relatedTarget as Node | null)) zone.classList.remove('survol');
  });
  zone.addEventListener('drop', (event) => {
    event.preventDefault();
    zone.classList.remove('survol');
    void take([...(event.dataTransfer?.files ?? [])]);
  });
}

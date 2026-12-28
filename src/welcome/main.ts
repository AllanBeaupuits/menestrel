// Le premier lancement de l'application : installer la voix française, ou remettre à plus tard.

import { platform } from '#plateforme';
import { receiveVoice } from '../options/files';
import { FRENCH_PAGE, isInstalled } from '../shared/models';

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

async function leave(): Promise<void> {
  await platform.write('accueil', true);
  // La bibliothèque ouvre aussi le document qui a lancé l'application, s'il y en a un.
  location.replace('livres.html');
}

function fail(text: string): void {
  $('.alerte').hidden = !text;
  $('.alerte').textContent = text;
}

function finish(): void {
  $('#prete').textContent = 'La voix est installée.';
  $('#passer').hidden = $('#plustard').hidden = true;
  $('#ouvrir').hidden = false;
  $('#ouvrir').focus();
}

$('#page').onclick = () => platform.openLink(FRENCH_PAGE);
$('#passer').onclick = $('#ouvrir').onclick = leave;
receiveVoice(document.body, finish, fail);

// Déjà installée, par une version qui n'avait pas cet accueil.
if (await isInstalled('fr')) await leave();

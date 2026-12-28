// Le premier lancement de l'application : la voix française s'installe toute seule.

import { platform } from '#plateforme';
import { install, isInstalled } from '../shared/models';

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const bar = $<HTMLProgressElement>('progress');

async function leave(): Promise<void> {
  await platform.write('accueil', true);
  // La bibliothèque ouvre aussi le document qui a lancé l'application, s'il y en a un.
  location.replace('livres.html');
}

/** Montre où en est l'installation : en cours, finie ou arrêtée. */
function show(title: string, detail: string, state: 'running' | 'done' | 'failed', error = ''): void {
  $('#titre').textContent = title;
  $('#detail').textContent = detail;
  $('.alerte').textContent = error;
  $('.alerte').hidden = !error;
  bar.hidden = state !== 'running';
  $('#ouvrir').hidden = state !== 'done';
  $('#reessayer').hidden = state !== 'failed';
  $('#passer').hidden = $('#plustard').hidden = state === 'done';
}

async function start(): Promise<void> {
  bar.removeAttribute('value');
  show('La voix française s’installe', 'C’est à faire une seule fois.', 'running');
  try {
    await install('fr', (loaded, total) => {
      if (!total) return;
      bar.value = loaded / total;
      $('#detail').textContent = `${Math.round(loaded / 1e6)} sur ${Math.round(total / 1e6)} Mo. C’est à faire une seule fois.`;
    });
    show('La voix française est installée', 'Il ne reste qu’à ajouter un PDF ou un livre.', 'done');
    $('#ouvrir').focus();
  } catch (error) {
    show('La voix française n’est pas installée', 'Le téléchargement s’est arrêté.', 'failed', error instanceof Error ? error.message : String(error));
  }
}

$('#passer').onclick = $('#ouvrir').onclick = leave;
$('#reessayer').onclick = start;

// Déjà installée, par une version qui n'avait pas cet accueil.
if (await isInstalled('fr')) await leave();
else await start();

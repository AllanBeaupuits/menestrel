// Le premier lancement de l'application : la voix française s'installe toute seule.

import { platform } from '#plateforme';
import { t } from '../shared/i18n';
import { install, isInstalled } from '../shared/models';
import { translatePage } from '../shared/page';

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const bar = $<HTMLProgressElement>('progress');
translatePage();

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
  const once = t('C’est à faire une seule fois.', 'This only happens once.');
  show(t('La voix française s’installe', 'Installing the French voice'), once, 'running');
  try {
    await install('fr', (loaded, total) => {
      if (!total) return;
      bar.value = loaded / total;
      const [done, all] = [loaded, total].map((bytes) => Math.round(bytes / 1e6));
      $('#detail').textContent = `${t(`${done} sur ${all} Mo`, `${done} of ${all} MB`)}. ${once}`;
    });
    show(t('La voix française est installée', 'The French voice is installed'), t('Il ne reste qu’à ajouter un PDF ou un livre.', 'All that’s left is to add a PDF or a book.'), 'done');
    $('#ouvrir').focus();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    show(t('La voix française n’est pas installée', 'The French voice is not installed'), t('Le téléchargement s’est arrêté.', 'The download stopped.'), 'failed', message);
  }
}

$('#passer').onclick = $('#ouvrir').onclick = leave;
$('#reessayer').onclick = start;

// Déjà installée, par une version qui n'avait pas cet accueil.
if (await isInstalled('fr')) await leave();
else await start();

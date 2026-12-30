import { $ } from './dom.ts';

/** Native dialogs own focus management, Escape and keyboard navigation. */
export function mountMenus(pause: () => void) {
  for (const trigger of document.querySelectorAll<HTMLButtonElement>('[data-dialog]')) {
    const dialog = $<HTMLDialogElement>(trigger.dataset.dialog!);
    trigger.onclick = () => {
      pause();
      dialog.showModal();
    };
  }
  const settings = $<HTMLDialogElement>('settings');
  for (const action of ['synth', 'measure']) {
    $(action).addEventListener('click', () => settings.close());
  }
  // Bring the simulated input switch back into reach while the demo runs.
  $('endTest').onclick = () => $('synth').click();
}

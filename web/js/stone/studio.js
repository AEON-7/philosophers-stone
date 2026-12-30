// The studio records its own mix (including the looper). The 3D console has a separate
// tape for its strings and drums. Both put finished takes on the same browser shelf.
import { createInstrument } from '../music/instrument.js';
import { mountPanel } from '../music/panel.js';

export async function studio(ctx, consolePlay) {
  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-label', 'Music Hall synthesizer');
  dialog.style.cssText = 'width:100%;height:100%;max-width:none;max-height:none;padding:0;border:0;margin:0;overflow:hidden';
  const it = createInstrument({ audio: ctx.audio, tier: ctx.engine.tier });
  let finish, panel;
  const done = new Promise(resolve => { finish = resolve; });
  const leave = () => {
    if (!it.recorder.on) finish();
    else panel.show('takes');
  };
  const off = consolePlay.on('gone', finish);
  try {
    document.body.append(dialog);
    dialog.addEventListener('cancel', e => { e.preventDefault(); leave(); });
    dialog.addEventListener('keydown', e => e.stopPropagation());
    it.on('escape', leave);
    const ui = ctx.hud.ui;
    panel = mountPanel(dialog, it, {
      onLeave: leave,
      audio: ui ? { setEnabled: on => ui.setSound(on, true), setVolume: ui.setVolume } : ctx.audio,
    });
    dialog.showModal();
    it.keyboard.focus();
    await done;
  } finally {
    off();
    panel?.dispose();
    it.dispose();
    dialog.close();
    dialog.remove();
  }
}

// "Use your own voice": say a few lines into the microphone and the bus uses them.
import LINES from './voices/lines.json';
import { all, save, remove, record } from './own.js';

const PARTS = [
  ['start', 'Setting off'], ['stop', 'At a stop'], ['squeeze', 'Bus is full'], ['go', 'Time to go'],
  ['ahead', 'You pass the rival'], ['behind', 'The rival passes you'], ['police', 'Police ahead'], ['fine', 'You are fined'],
  ['grip', 'People are slipping'], ['fall', 'Someone falls off'], ['pothole', 'You hit a pothole'], ['crash', 'You crash'],
  ['cow', 'You hit a cow'], ['win', 'You win'], ['lose', 'You lose'],
].map(([key, when]) => [key, when, LINES[key][0].text]);

export async function openRecorder(box, sound, close) {
  const clips = await all();
  const note = box.querySelector('#rec-note');
  const list = box.querySelector('ul');
  let busy = null;
  note.textContent = 'Shout like a real khalasi. Clips stay on this device.';
  const button = (text, className, click, label) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.className = className;
    b.onclick = click;
    b.setAttribute('aria-label', label);
    return b;
  };
  const draw = () => list.replaceChildren(...PARTS.map(([key, when, line]) => {
    const li = document.createElement('li');
    const words = document.createElement('div');
    const small = document.createElement('span');
    small.textContent = when;
    const say = document.createElement('b');
    say.lang = 'ne';
    say.textContent = line;
    words.append(small, say);
    const tools = document.createElement('div');
    const mine = busy?.key === key;
    if (!clips[key] && !busy) tools.append(button('Hear', 'small quiet', () => sound.sample(key), `Hear ours: ${when}`));
    if (clips[key] && !mine) {
      tools.append(
        button('Play', 'small', () => { const a = new Audio(URL.createObjectURL(clips[key])); a.onended = () => URL.revokeObjectURL(a.src); a.play(); }, `Play: ${when}`),
        button('Delete', 'small quiet', async () => { await remove(key); delete clips[key]; draw(); }, `Delete: ${when}`),
      );
    }
    tools.append(button(mine ? 'Stop' : clips[key] ? 'Redo' : 'Record', `small ${mine ? 'live' : 'main'}`, () => toggle(key), `${mine ? 'Stop' : 'Record'}: ${when}`));
    li.append(words, tools);
    return li;
  }));
  async function toggle(key) {
    if (busy) { const was = busy.key; busy.stop(); if (was === key) return; await busy?.finished; }
    try {
      const rec = await record();
      busy = { key, stop: rec.stop };
      draw();
      busy.finished = rec.done.then(async (blob) => {
        busy = null;
        if (blob.size) { clips[key] = blob; try { await save(key, blob); } catch { note.textContent = 'This browser could not save the clip. It will work until you close the page.'; } }
        draw();
      });
    } catch {
      note.textContent = 'The microphone is not available. Allow it for this page in your browser, then try again.';
    }
  }
  box.querySelector('#rec-done').onclick = async () => {
    if (busy) { busy.stop(); await busy.finished; }
    await sound.setOwn(clips);
    close();
  };
  draw();
  box.scrollTop = 0;
  list.querySelector('button').focus({ preventScroll: true });
}

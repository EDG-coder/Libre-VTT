// The simplest kind of plugin: one chat command, sandboxed, no internet.
// /pick a, b, c  (or /scegli a, b, c) writes one of the options in chat.
export function activate(vtt) {
  const pick = args => {
    const options = String(args || '').split(',').map(s => s.trim()).filter(Boolean);
    if (options.length < 2) return vtt.chat.write(vtt.t('usage'));
    vtt.chat.write(vtt.t('result', { choice: options[Math.floor(Math.random() * options.length)] }));
  };
  vtt.commands.add('pick', pick);
  vtt.commands.add('scegli', pick);
}

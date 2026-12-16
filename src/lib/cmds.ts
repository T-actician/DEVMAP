import type { StepCmd, StepData } from '../types';

export type Sh = StepCmd['shell'];

/** Tag a command with the shell it belongs to, only when it clearly works in just one of them. */
export function guessShell(t: string): Sh {
  if (/^[A-Z][a-z]+-[A-Z][A-Za-z]+\b/.test(t) || /\$(HOME|env:|PWD|PSScriptRoot)\b/i.test(t)) return 'ps';
  if (/^cd\s+\/d\b/i.test(t) || /%[A-Za-z_]+%/.test(t) || /^echo\s+.*>\s*\S+/i.test(t) || /^(del|rmdir|rd)\s/i.test(t)) return 'cmd';
  return 'all';
}

/** Structured commands for a step. Always consistent with step.commands (the plain list other features use). */
export function cmdsOf(d: StepData): StepCmd[] {
  const list = d.cmdList ?? [];
  if (list.length === d.commands.length && list.every((c, i) => c.text === d.commands[i])) return list;
  return d.commands.map((t) => list.find((c) => c.text === t) ?? { text: t, note: '', shell: guessShell(t) });
}

export const shellKey = (s: 'cmd' | 'powershell'): Sh => (s === 'powershell' ? 'ps' : 'cmd');

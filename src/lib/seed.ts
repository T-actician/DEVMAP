import type { FlowEdge, FlowNode, Knowledge, MapDoc, StepCmd, StepData, Workspace } from '../types';
import { blankStep } from './analyze';
import { autoLayout } from './layout';
import { now, uid } from './util';

type C = [text: string, note?: string, shell?: StepCmd['shell']];
const cmds = (l: C[]): StepCmd[] => l.map(([text, note = '', shell = 'all']) => ({ text, note, shell }));
const step = (title: string, icon: string, description: string, c: C[] = [], extra: Partial<StepData> = {}): FlowNode => {
  const cmdList = cmds(c);
  return { id: uid(), type: 'devmap', position: { x: 0, y: 0 }, data: { ...blankStep('step', title), icon, description, cmdList, commands: cmdList.map((x) => x.text), techs: ['Git'], ...extra } };
};
const node = (kind: StepData['kind'], title: string): FlowNode => ({ id: uid(), type: 'devmap', position: { x: 0, y: 0 }, data: blankStep(kind, title) });
const E = (s: FlowNode, t: FlowNode, label?: string, h?: string): FlowEdge => ({ id: uid(), source: s.id, target: t.id, label, sourceHandle: h });
const chain = (n: FlowNode[]) => n.slice(0, -1).map((x, i) => E(x, n[i + 1]));

export function vistaMap(): MapDoc {
  const t = now();
  const start = node('start', 'Start'); const end = node('end', 'Finish');
  const s1 = step('Open the terminal in VS Code', 'terminal', 'In VS Code press Ctrl + ` (the backtick key) to open a terminal. The command on the right tells you which folder you are in.', [['cd', 'Prints the folder you are in', 'cmd'], ['pwd', 'Prints the folder you are in', 'ps']], { techs: ['VS Code'] });
  const s2 = step('Go to your Desktop', 'terminal', 'Move into the Desktop folder so your project is easy to find.', [['cd /d %USERPROFILE%\\Desktop', 'Goes to your Desktop (/d also switches drive if needed)', 'cmd'], ['cd $HOME\\Desktop', 'Goes to your Desktop', 'ps']]);
  const s3 = step('Create the Vista folder', 'terminal', 'Make a new empty folder for the project and step inside it.', [['mkdir Vista', 'Makes a new folder called Vista'], ['cd Vista', 'Goes inside the Vista folder']]);
  const s4 = step('Open it in VS Code', 'laptop', 'This opens the folder in a new VS Code window. Use the terminal in that new window from now on (Ctrl + `).', [['code .', 'The dot means "this folder"']], { techs: ['VS Code'] });
  const s5 = step('Check that Git is installed', 'git', 'If you see "not recognized", install Git, then close and reopen VS Code.', [['git --version', 'Prints a version number if Git is installed']], { links: [{ label: 'Download Git', url: 'https://git-scm.com/downloads' }] });
  const s6 = step('Tell Git who you are (first time only)', 'git', 'Git stamps your name and email on every save. You only do this once per computer.', [['git config --global user.name "Your Name"', 'Shown next to your saves'], ['git config --global user.email "you@example.com"', 'Use the email of your GitHub account']]);
  const s7 = step('Start Git in the folder', 'git', 'This turns the folder into a Git project (a "repository").', [['git init -b main', '-b main names the first branch "main"']]);
  const s8 = step('Create your first file', 'file', 'Git needs at least one file to save. A README is the project\'s title page.', [['echo # Vista> README.md', 'Creates README.md with a title inside', 'cmd'], ['Set-Content README.md "# Vista"', 'Creates README.md with a title inside', 'ps']], { techs: ['Git'] });
  const s9 = step('See what changed', 'git', 'Run this often. It shows what Git has noticed. Red means "not saved yet".', [['git status', 'Your best friend: shows files that changed']]);
  const s10 = step('Stage your files', 'git', 'Staging means "include these files in my next save".', [['git add .', 'The dot means every changed file']]);
  const s11 = step('Save a snapshot (commit)', 'git', 'A commit is a saved snapshot of your project with a short message describing it.', [['git commit -m "Initial commit"', 'The text in quotes describes this save'], ['git log --oneline', 'Shows your saves so far']]);
  const s12 = step('Check your GitHub login', 'github', 'The GitHub tool (gh) lets you create repositories from the terminal.', [['gh auth status', 'Says whether you are logged in'], ['winget install --id GitHub.cli', 'Only if "gh" is not recognized. Then reopen VS Code']], { techs: ['GitHub'], links: [{ label: 'GitHub CLI', url: 'https://cli.github.com' }] });
  const d1 = node('decision', 'Logged in to GitHub?'); d1.data.description = 'Look at what gh auth status printed.';
  const s13 = step('Log in to GitHub', 'github', 'Follow the prompts: GitHub.com, then HTTPS, then Yes, then "Login with a web browser". Copy the code, press Enter, and paste it in the browser.', [['gh auth login', 'Opens the login flow']], { techs: ['GitHub'] });
  const s14 = step('Create the repo and upload', 'rocket', 'Creates Vista on GitHub, connects your folder to it, and uploads your commit.', [['gh repo create Vista --private --source=. --remote=origin --push', 'Use --public instead of --private to make it public']], { techs: ['GitHub'] });
  const s15 = step('See it on GitHub', 'globe', 'Opens your new repository in the browser.', [['gh repo view --web', 'Opens github.com/your-name/Vista']], { techs: ['GitHub'] });
  const s16 = step('Make a branch to try something', 'git', 'A branch is a safe copy to experiment on. "main" stays untouched until you merge.', [['git switch -c feature/login', 'Creates a branch and moves onto it'], ['git branch', 'Lists branches. The * marks where you are']]);
  const s17 = step('Save work on the branch', 'git', 'After you edit a file, stage and commit it just like before.', [['git add .'], ['git commit -m "Add login page"', 'Describe what you changed']]);
  const s18 = step('Upload the branch', 'rocket', 'Sends the branch to GitHub. -u links it so next time a plain "git push" works.', [['git push -u origin feature/login', 'First push of this branch']], { techs: ['GitHub'] });
  const s19 = step('Merge it back into main', 'git', 'Go back to main, bring in the branch work, and upload.', [['git switch main', 'Moves back to main'], ['git merge feature/login', 'Brings the branch work into main'], ['git push', 'Uploads main to GitHub']]);
  const nodes = [start, s1, s2, s3, s4, s5, s6, s7, s8, s9, s10, s11, s12, d1, s13, s14, s15, s16, s17, s18, s19, end];
  const edges = [...chain([start, s1, s2, s3, s4, s5, s6, s7, s8, s9, s10, s11, s12]), E(s12, d1), E(d1, s14, 'Yes', 'r'), E(d1, s13, 'No', 'l'), E(s13, s14), ...chain([s14, s15, s16, s17, s18, s19, end])];
  return { id: uid(), kind: 'project', name: 'Vista', subtitle: 'Git & GitHub from zero (VS Code terminal)', version: 'v1.0', tags: ['Git', 'GitHub', 'Beginner'], favorite: true, nodes: autoLayout(nodes, edges), edges, createdAt: t, updatedAt: t, versions: [] };
}

function saveWorkflow(): MapDoc {
  const t = now(); const start = node('start', 'Start'); const end = node('end', 'Finish');
  const a = step('Stage your changes', 'git', 'Pick what goes into the next save.', [['git add .', 'The dot means every changed file']]);
  const b = step('Commit', 'git', 'Save a snapshot with a message.', [['git commit -m "describe what changed"', 'Write what you did, in a few words']]);
  const c = step('Push to GitHub', 'rocket', 'Upload your saves.', [['git push', 'Sends your commits to GitHub']], { techs: ['GitHub'] });
  const nodes = [start, a, b, c, end]; const edges = chain(nodes);
  return { id: uid(), kind: 'workflow', name: 'Save your work', subtitle: 'add → commit → push', version: 'v1.0', tags: ['Git'], favorite: false, nodes: autoLayout(nodes, edges), edges, createdAt: t, updatedAt: t, versions: [] };
}

function guideKnowledge(): Knowledge[] {
  const t = now();
  const k = (title: string, kind: Knowledge['kind'], tags: string[], body: string, commands: string[]): Knowledge => ({ id: uid(), title, kind, body, commands, code: '', codeLang: '', links: [], tech: ['Git'], tags, favorite: false, createdAt: t, updatedAt: t });
  return [
    k('Everyday Git commands', 'command', ['beginner'], 'The handful of commands you use all day.', ['git status', 'git add .', 'git commit -m "message"', 'git log --oneline', 'git diff', 'git push', 'git pull']),
    k('CMD vs PowerShell cheat sheet', 'note', ['beginner', 'terminal'], 'Git and gh commands are identical in both. File and folder commands differ.\n\nShow current folder: CMD  cd   |  PowerShell  pwd\nGo to Desktop: CMD  cd /d %USERPROFILE%\\Desktop   |  PowerShell  cd $HOME\\Desktop\nCreate a file with text: CMD  echo # Title> README.md   |  PowerShell  Set-Content README.md "# Title"\nDelete a file: CMD  del file.txt   |  PowerShell  Remove-Item file.txt\nList files: CMD  dir   |  PowerShell  dir or Get-ChildItem\nTell which shell you have: a prompt starting with PS is PowerShell.', []),
    k('Fixing common Git errors', 'solution', ['beginner', 'troubleshooting'], '"git" is not recognized -> install Git from git-scm.com, then reopen VS Code.\nfatal: not a git repository -> run git init, or cd into the project folder.\nfatal: No configured push destination -> there is no GitHub repo linked yet. Create it with gh repo create NAME --source=. --push.\nAuthor identity unknown -> set user.name and user.email (see the Vista guide).\nA stray file named like a command (tar, git, gh) -> you pasted the prompt text (C:\\...>) together with the command. Copy only the command.', ['git remote -v', 'git config --list']),
  ];
}

export function sampleContent() { return { maps: [vistaMap(), saveWorkflow()], knowledge: guideKnowledge() }; }

export function seedWorkspace(): Workspace {
  const { maps, knowledge } = sampleContent();
  return {
    schema: 1, knowledge, maps, activeMapId: maps[0].id,
    activity: [{ id: uid(), text: 'Welcome to DEVMAP — start with the Vista guide', at: now(), color: '#27e16b' }],
    settings: { theme: 'dark', autosave: true, useAI: false, shell: 'cmd', ollamaUrl: 'http://127.0.0.1:11434', model: '' },
  };
}

import { useEffect, useId, useState, type FormEvent } from 'react';
import { UserRound, Palette, Database, AppWindow, Download, Upload, HardDrive, Keyboard, Check, Sun, Moon, Monitor, ArrowUpRight } from 'lucide-react';
import { useWorkspace } from '../lib/store';
import { api, isDesktop, modKey } from '../lib/api';
import { BOARD_COLORS, type AppPreferences, type User, type Theme } from '../lib/model';
import { readableError } from '../lib/store';
import { PageHeader } from '../components/ui';
import { readReduceTransparency, setReduceTransparency } from '../lib/appearance';
import { importFiles, pickedFiles } from '../lib/files';
import { FolderInput } from 'lucide-react';
/** An iOS-style switch row. */
function SwitchRow({ title, detail, checked, disabled = false, onChange }: { title: string; detail: string; checked: boolean; disabled?: boolean; onChange(value: boolean): void }) {
  const id = useId();
  return <div className="switch-row"><div><strong id={id}>{title}</strong><p>{detail}</p></div><button role="switch" aria-checked={checked} aria-labelledby={id} className="switch" disabled={disabled} onClick={() => onChange(!checked)}><span/></button></div>;
}
/** Transparency is a per-device display preference, so it lives in local storage. */
function TransparencySwitch() {
  const [reduced, setReduced] = useState(readReduceTransparency);
  return <SwitchRow title="Reduce Transparency" detail="Use solid backgrounds instead of the frosted glass and blurred desktop." checked={reduced} onChange={value => { setReduceTransparency(value); setReduced(value); }}/>;
}
/** Desktop only: tray behaviour and launching at login. */
function BackgroundSettings() {
  const [preferences, setPreferences] = useState<AppPreferences | null>(null); const notify = useWorkspace(state => state.notify);
  useEffect(() => { void api.getPreferences?.().then(setPreferences).catch(() => setPreferences(null)); }, []);
  if (!preferences) return null;
  const update = async (patch: Partial<Pick<AppPreferences, 'closeToTray' | 'openAtLogin'>>) => {
    try { setPreferences(await api.setPreferences!(patch)); } catch (error) { notify(readableError(error, 'Could not change this setting.'), true); }
  };
  return <section className="settings-section"><header><span className="settings-icon teal"><AppWindow size={16} strokeWidth={2.2}/></span><div><h2>Background</h2><p>Keep HORA close without keeping it open.</p></div></header>
    <SwitchRow title="Keep running in the background" detail="Closing the window leaves HORA in your hidden icons. After a minute hidden it shrinks to a small tray-only process; opening it again takes a moment." checked={preferences.closeToTray} onChange={value => void update({ closeToTray: value })}/>
    <SwitchRow title="Open at login" detail={preferences.loginItemSupported ? 'Starts quietly in the hidden icons when you sign in.' : 'Available in the installed app.'} checked={preferences.openAtLogin} disabled={!preferences.loginItemSupported} onChange={value => void update({ openAtLogin: value })}/>
  </section>;
}
function Profile({ user }: { user: User }) {
  const [name, setName] = useState(user.name); const [bio, setBio] = useState(user.bio); const [busy, setBusy] = useState(false); const act = useWorkspace(state => state.act);
  const submit = async (event: FormEvent) => { event.preventDefault(); setBusy(true); await act(client => client.saveUser({ ...useWorkspace.getState().workspace!.user, name, bio }), 'Profile saved'); setBusy(false); };
  return <form className="settings-profile" onSubmit={submit}><div className="profile-avatar">{name[0]?.toUpperCase() || 'H'}</div><div className="form-stack"><label>Your name<input placeholder="What should we call you?" value={name} onChange={event => setName(event.target.value)} maxLength={100}/></label><label>A note about this space<textarea rows={2} value={bio} onChange={event => setBio(event.target.value)} placeholder="What are you working toward?" maxLength={5000}/></label><button className="button" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button></div></form>;
}
export function Settings() {
  const workspace = useWorkspace(state => state.workspace)!; const act = useWorkspace(state => state.act); const confirm = useWorkspace(state => state.confirm); const notify = useWorkspace(state => state.notify); const [location, setLocation] = useState('');
  useEffect(() => { void api.dataLocation().then(setLocation).catch(() => setLocation('Could not read the data location.')); }, []);
  return <div className="page settings-page"><PageHeader eyebrow="MAKE YOURSELF AT HOME" title="Settings" description="Your workspace, the way you like it."/>
    <section className="settings-section"><header><span className="settings-icon blue"><UserRound size={16} strokeWidth={2.2}/></span><div><h2>Profile</h2><p>A name for the place you return to.</p></div></header><Profile key={workspace.user.name + workspace.user.bio} user={workspace.user}/></section>
    <section className="settings-section"><header><span className="settings-icon indigo"><Palette size={16} strokeWidth={2.2}/></span><div><h2>Appearance</h2><p>Choose the light and a color.</p></div></header><div className="appearance-options">{([{ value: 'light', label: 'Daylight', icon: Sun }, { value: 'dark', label: 'After hours', icon: Moon }, { value: 'system', label: 'With your system', icon: Monitor }] as const).map(theme => <button key={theme.value} className={`theme-option ${workspace.user.theme === theme.value ? 'selected' : ''}`} aria-pressed={workspace.user.theme === theme.value} onClick={() => void act(client => client.saveUser({ ...workspace.user, theme: theme.value as Theme }))}><div className={`theme-preview ${theme.value}`}><span/><div><i/><i/><i/></div></div><span><theme.icon size={15}/>{theme.label}{workspace.user.theme === theme.value && <Check size={15}/>}</span></button>)}</div><div className="accent-row"><span>Accent color</span><div className="color-picker">{BOARD_COLORS.map(color => <button key={color} style={{ background: color }} aria-label={`Set accent ${color}`} aria-pressed={workspace.user.accent === color} onClick={() => void act(client => client.saveUser({ ...workspace.user, accent: color }))}>{workspace.user.accent === color && <Check size={16}/>}</button>)}</div></div><TransparencySwitch/></section>
    <BackgroundSettings/>
    <section className="settings-section"><header><span className="settings-icon green"><Database size={16} strokeWidth={2.2}/></span><div><h2>Your data</h2><p>{isDesktop ? 'Notes and habits are saved in a local SQLite database.' : 'You are using the browser workspace. It is separate from your desktop data.'}</p></div></header><div className="data-row"><div><strong>Export a backup</strong><p>All boards, notes, images, habits, and preferences in one JSON file.</p></div><button className="button secondary" onClick={async () => { const result = await act(client => client.exportBackup()); if (result?.value) notify('Backup exported'); }}><Download size={15}/>Export</button></div><div className="data-row"><div><strong>Restore a backup</strong><p>Replaces this workspace after validation. A safety copy is kept first.</p></div><button className="button secondary" onClick={async () => { if (isDesktop || await confirm('Restore a workspace?', 'Choose a HORA backup next. Its contents will replace this browser workspace. A safety copy will be kept in this browser.')) { const result = await act(client => client.importBackup()); if (result?.value) notify('Workspace restored'); } }}><Upload size={15}/>Import</button></div><div className="data-row"><div><strong>Import Markdown or an Obsidian vault</strong><p>Folders become boards and subfolders. Links, embeds, images, tags, and properties come along{isDesktop ? '; other files are linked where they are' : ''}.</p></div><label className="button secondary"><FolderInput size={15}/>Choose Folder<input type="file" hidden aria-label="Import a folder of Markdown files" {...{ webkitdirectory: '', directory: '' }} onChange={event => { const list = pickedFiles(event.target.files); event.target.value = ''; void importFiles(list, { folder: true }); }}/></label></div><div className="data-location"><HardDrive size={16}/><div><strong>Data location</strong><code>{location || 'Reading location…'}</code></div></div></section>
    <section className="settings-section"><header><span className="settings-icon gray"><Keyboard size={16} strokeWidth={2.2}/></span><div><h2>A few shortcuts</h2><p>Keep your hands where you’re writing.</p></div></header><div className="shortcut-list">{[['Search everything', `${modKey} K`], ['New note', `${modKey} N`], ['Today’s daily note', `${modKey} Shift D`], ['Save the current note', `${modKey} S`], ['Show or hide the sidebar', `${modKey} \\`], ['Back / forward', `${modKey} [  ·  ${modKey} ]`], ['Settings', `${modKey} ,`]].map(([label, key]) => <div key={label}><span>{label}</span><kbd>{key}</kbd></div>)}</div></section>
    <footer className="settings-about"><span className="about-wordmark">hora<span>.</span></span><p>Version {__APP_VERSION__}<br/>A personal place for notes and everyday progress.</p><a href="#/notes">Back to your Shelter<ArrowUpRight size={15}/></a></footer>
  </div>;
}


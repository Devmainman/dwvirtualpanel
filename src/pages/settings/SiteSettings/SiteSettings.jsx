// Admin → Site Settings: site name and links, logo and icon, signal costs, and email (SMTP).
// Every field here is read by the platform; GET/POST /api/admin/settings.
import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Save, Globe, Image as ImageIcon, Mail, Signal, Loader2, Send, RotateCcw, Trash2, Upload, Phone, Share2 } from 'lucide-react';
import { getSettings, saveSettings, sendTestEmail } from './settingsService';
import SettingCard from './SettingCard';
import { useAuth } from '../../../context/AuthContext';
import { STATIC_BASE_URL } from '../../../api/config';
import { toast } from '../../../lib/toast';

const TABS = [
  { id: 'general', label: 'General', icon: Globe },
  { id: 'branding', label: 'Logo & icon', icon: ImageIcon },
  { id: 'contact', label: 'Contact & social', icon: Phone },
  { id: 'signal', label: 'Signal strength', icon: Signal },
  { id: 'email', label: 'Email', icon: Mail }
];

// The fields this page owns; nothing else in the settings document is sent back.
const FIELDS = ['websiteName', 'frontendURL', 'logoutUrl', 'referralCommission',
  'smtpHost', 'smtpPort', 'smtpEncryption', 'smtpUsername', 'smtpMailFromName', 'smtpMailFromAddress',
  'supportEmail', 'supportPhone', 'supportWhatsapp', 'companyAddress',
  'socialTelegram', 'socialX', 'socialInstagram', 'socialFacebook', 'socialLinkedin', 'socialYoutube'];
// Social links on the public site (Contact page and footer).
const SOCIALS = [['socialTelegram', 'Telegram', 'https://t.me/yourchannel'], ['socialX', 'X (Twitter)', 'https://x.com/yourname'], ['socialInstagram', 'Instagram', 'https://instagram.com/yourname'], ['socialFacebook', 'Facebook', 'https://facebook.com/yourpage'], ['socialLinkedin', 'LinkedIn', 'https://linkedin.com/company/yourname'], ['socialYoutube', 'YouTube', 'https://youtube.com/@yourchannel']];
// Products that use signal come from the server (services/signal.js), so new ones appear here
// automatically. Help text for the few whose rule differs from "used per action, 0 = free".
const SIGNAL_HELP = {
  trading: 'Used by each live crypto trade. 0 turns live crypto trading off.',
  copyTrading: 'Needed to start copying a trader (not used up). 0 = no requirement.',
  mining: 'Used each time a user starts mining.',
  tradingPackages: 'Used each time a user starts an investment plan.',
  aiTrader: 'Used each time a user subscribes to an AI bot.',
  deposit: 'Used each time a user submits a deposit.',
  withdrawal: 'Used each time a user requests a withdrawal (on top of each method’s own minimum).',
  cards: 'Used each time a user requests a card.',
  rewardClaim: 'Used each time a user claims a reward.',
  walletConnect: 'Used each time a user connects a wallet.',
  coldStorage: 'Used each time a user creates a vault.'
};
const signalList = (s) => Object.entries(s?.signalFeatures || { trading: 'Live crypto trading', copyTrading: 'Copy trading', mining: 'Mining' })
  .map(([key, label]) => ({ key, label, help: SIGNAL_HELP[key] || 'Used by each purchase or trade.' }));

const pick = (s) => ({
  ...Object.fromEntries(FIELDS.map((k) => [k, s?.[k] ?? ''])),
  signalStrength: Object.fromEntries(signalList(s).map(({ key }) => [key, s?.signalStrength?.[key] ?? 0]))
});

const inputCls = 'w-full bg-[#303943] border border-[#3A4451] text-[#E2E8F0] placeholder:text-[#6B7280] p-2 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none';
const labelCls = 'block text-sm font-medium text-[#9CA3AF] mb-1';
const hintCls = 'text-xs text-[#6B7280] mt-1';

function Field({ label, hint, children }) {
  return (
    <div>
      <label className={labelCls}>{label}</label>
      {children}
      {hint && <p className={hintCls}>{hint}</p>}
    </div>
  );
}

function ImagePicker({ title, current, file, onPick, onRemove, removed, hint, square }) {
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);
  const src = preview || (!removed && current ? `${STATIC_BASE_URL}${current}` : null);
  return (
    <SettingCard title={title} icon={<ImageIcon className="h-5 w-5 text-blue-500" />}>
      <div className="flex flex-col sm:flex-row sm:items-center gap-5">
        <div className={`${square ? 'h-24 w-24' : 'h-24 w-56'} shrink-0 rounded-lg border border-[#3A4451] bg-[#1E252C] flex items-center justify-center overflow-hidden`}>
          {src ? <img src={src} alt="" className="max-h-full max-w-full object-contain" /> : <span className="text-xs text-[#6B7280]">None</span>}
        </div>
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex items-center gap-2 cursor-pointer bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm font-medium">
              <Upload className="h-4 w-4" />{src ? 'Replace' : 'Upload'}
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,image/x-icon,.svg,.ico" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onPick(f); e.target.value = ''; }} />
            </label>
            {src && (
              <button type="button" onClick={onRemove} className="inline-flex items-center gap-2 bg-[#303943] hover:bg-[#3A4451] text-[#E2E8F0] px-4 py-2 rounded-md text-sm">
                <Trash2 className="h-4 w-4" />Remove
              </button>
            )}
          </div>
          <p className={hintCls}>{hint} PNG, JPG, WebP, GIF, SVG or ICO, up to 2 MB.</p>
          {file && <p className="text-xs text-amber-300">New image selected. Save to apply it.</p>}
          {removed && !file && <p className="text-xs text-amber-300">Will be removed when you save.</p>}
        </div>
      </div>
    </SettingCard>
  );
}

const SiteSettings = () => {
  const { token } = useAuth();
  const [tab, setTab] = useState('general');
  const [saved, setSaved] = useState(null);      // settings as on the server
  const [form, setForm] = useState(null);        // editable copy
  const [files, setFiles] = useState({});        // { logo, icon }
  const [remove, setRemove] = useState({});      // { logo: true, icon: true }
  const [smtpPassword, setSmtpPassword] = useState('');
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [testTo, setTestTo] = useState('');
  const [testing, setTesting] = useState(false);

  const load = async () => {
    setLoadError('');
    try {
      const s = await getSettings(token);
      setSaved(s);
      setForm(pick(s));
    } catch (e) {
      setLoadError(e.message);
    }
  };
  useEffect(() => { if (token) load(); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setSignal = (k, v) => setForm((f) => ({ ...f, signalStrength: { ...f.signalStrength, [k]: v } }));

  const dirty = useMemo(() => {
    if (!form || !saved) return false;
    return JSON.stringify(form) !== JSON.stringify(pick(saved)) || !!files.logo || !!files.icon || !!remove.logo || !!remove.icon || smtpPassword !== '';
  }, [form, saved, files, remove, smtpPassword]);

  const reset = () => { setForm(pick(saved)); setFiles({}); setRemove({}); setSmtpPassword(''); };

  const save = async () => {
    setSaving(true);
    try {
      const body = { ...form };
      if (smtpPassword) body.smtpPassword = smtpPassword;
      if (remove.logo && !files.logo) body.removeLogo = true;
      if (remove.icon && !files.icon) body.removeIcon = true;
      const s = await saveSettings(body, files, token);
      setSaved(s);
      setForm(pick(s));
      setFiles({});
      setRemove({});
      setSmtpPassword('');
      toast.success('Settings saved');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const test = async () => {
    if (dirty) { toast.error('Save your changes first, then send a test email'); return; }
    setTesting(true);
    try { toast.success(await sendTestEmail(testTo.trim(), token)); } catch (e) { toast.error(e.message); } finally { setTesting(false); }
  };

  const header = (
    <div className="flex flex-col md:flex-row md:items-center border border-[#2F3944] justify-between mb-6 bg-[#282F36] p-4 rounded-sm">
      <h1 className="text-2xl font-semibold text-[#aab8c5]">Site Settings</h1>
      <div className="flex items-center space-x-2 text-[#aab8c5] bg-[#303943] px-3 py-1 rounded-full text-sm mt-2 md:mt-0">
        <span>Settings</span><ChevronRight size={16} className="text-gray-500" /><span className="font-medium">Site Settings</span>
      </div>
    </div>
  );

  if (loadError) {
    return (
      <div className="flex-1 overflow-y-auto bg-[#1E252C] p-6">
        {header}
        <div className="bg-[#282F36] border border-red-500/30 rounded-lg p-6 text-center">
          <p className="text-red-300 mb-4">{loadError}</p>
          <button type="button" onClick={load} className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-md text-sm font-medium">Try again</button>
        </div>
      </div>
    );
  }
  if (!form) {
    return (
      <div className="flex-1 overflow-y-auto bg-[#1E252C] p-6">
        {header}
        <div className="flex items-center justify-center gap-2 text-[#aab8c5] py-16"><Loader2 className="h-5 w-5 animate-spin" />Loading settings…</div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-[#1E252C] p-6 pb-28">
      {header}

      <div className="flex mb-6 overflow-x-auto border-b border-[#2F3944]">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" onClick={() => setTab(id)}
            className={`px-4 py-2 font-medium flex items-center gap-2 whitespace-nowrap ${tab === id ? 'text-blue-400 border-b-2 border-blue-400' : 'text-[#A5AFC4] hover:text-blue-300'}`}>
            <Icon className="h-4 w-4" />{label}
          </button>
        ))}
      </div>

      {tab === 'general' && (
        <>
          <SettingCard title="Website" icon={<Globe className="h-5 w-5 text-blue-500" />}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Field label="Website name" hint="Shown in the app header, emails and receipts.">
                <input className={inputCls} value={form.websiteName} onChange={(e) => set('websiteName', e.target.value)} placeholder="e.g. Apex Markets" />
              </Field>
              <Field label="Frontend URL" hint="Address of the user app. Used when you open a user's account from the admin panel.">
                <input className={inputCls} value={form.frontendURL} onChange={(e) => set('frontendURL', e.target.value)} placeholder="https://app.example.com" />
              </Field>
              <Field label="Logout URL" hint="Where users go after signing out. A full link or a path such as /auth.">
                <input className={inputCls} value={form.logoutUrl} onChange={(e) => set('logoutUrl', e.target.value)} placeholder="/auth" />
              </Field>
            </div>
          </SettingCard>
          <SettingCard title="Referrals and limits" icon={<Globe className="h-5 w-5 text-purple-500" />}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Field label="Referral commission" hint="Bonus paid for each referred user, in the platform's base currency. Shown on the public Refer a friend page.">
                <input type="number" min="0" step="any" className={inputCls} value={form.referralCommission} onChange={(e) => set('referralCommission', e.target.value)} />
              </Field>
              <div>
                <p className="block text-sm font-medium text-[#9CA3AF] mb-1">Balance limit for the default package</p>
                <p className="text-xs text-[#6B7280] leading-relaxed">
                  Users who haven’t bought a package are limited by the default (Basic) package’s threshold.
                  Change it in <a href="/accounts-package" className="text-blue-400 hover:underline">Accounts Package</a>, so there is only one place to set it.
                </p>
              </div>
            </div>
          </SettingCard>
        </>
      )}

      {tab === 'contact' && (
        <>
          <SettingCard title="Contact details" icon={<Phone className="h-5 w-5 text-blue-500" />}>
            <p className="text-sm text-[#9CA3AF] mb-5">Shown on the public Contact page and in the website footer. Leave a field empty to hide it.</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Field label="Support email">
                <input type="email" className={inputCls} value={form.supportEmail} onChange={(e) => set('supportEmail', e.target.value)} placeholder="support@example.com" />
              </Field>
              <Field label="Phone">
                <input className={inputCls} value={form.supportPhone} onChange={(e) => set('supportPhone', e.target.value)} placeholder="+1 555 010 0100" />
              </Field>
              <Field label="WhatsApp number" hint="With country code; the site links to a WhatsApp chat.">
                <input className={inputCls} value={form.supportWhatsapp} onChange={(e) => set('supportWhatsapp', e.target.value)} placeholder="+1 555 010 0100" />
              </Field>
              <Field label="Address">
                <textarea rows={3} className={inputCls} value={form.companyAddress} onChange={(e) => set('companyAddress', e.target.value)} placeholder={'Street, city\nCountry'} />
              </Field>
            </div>
          </SettingCard>
          <SettingCard title="Social links" icon={<Share2 className="h-5 w-5 text-purple-500" />}>
            <p className="text-sm text-[#9CA3AF] mb-5">Full links starting with https://. Each one shows as an icon in the footer and on the Contact page.</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {SOCIALS.map(([k, label, ph]) => (
                <Field key={k} label={label}>
                  <input className={inputCls} value={form[k]} onChange={(e) => set(k, e.target.value)} placeholder={ph} />
                </Field>
              ))}
            </div>
          </SettingCard>
        </>
      )}

      {tab === 'branding' && (
        <>
          <ImagePicker title="Logo" current={saved.logo} file={files.logo} removed={remove.logo}
            onPick={(f) => { setFiles((x) => ({ ...x, logo: f })); setRemove((x) => ({ ...x, logo: false })); }}
            onRemove={() => { setFiles((x) => ({ ...x, logo: undefined })); setRemove((x) => ({ ...x, logo: true })); }}
            hint="Shown in the app header and sign-in pages." />
          <ImagePicker square title="Icon" current={saved.icon} file={files.icon} removed={remove.icon}
            onPick={(f) => { setFiles((x) => ({ ...x, icon: f })); setRemove((x) => ({ ...x, icon: false })); }}
            onRemove={() => { setFiles((x) => ({ ...x, icon: undefined })); setRemove((x) => ({ ...x, icon: true })); }}
            hint="Browser tab icon. Square images work best." />
        </>
      )}

      {tab === 'signal' && (
        <SettingCard title="Signal strength" icon={<Signal className="h-5 w-5 text-teal-400" />}>
          <p className="text-sm text-[#9CA3AF] mb-5">Each user has a signal strength from 0% to 100%, raised with signal packages. Set how much each action uses; 0 makes it free. Users without enough signal are told how much they need.</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {signalList(saved).map(({ key, label, help }) => (
              <Field key={key} label={`${label} (%)`} hint={help}>
                <input type="number" min="0" max="100" step="any" className={inputCls} value={form.signalStrength[key]} onChange={(e) => setSignal(key, e.target.value)} />
              </Field>
            ))}
          </div>
        </SettingCard>
      )}

      {tab === 'email' && (
        <>
          <SettingCard title="SMTP server" icon={<Mail className="h-5 w-5 text-red-400" />}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Field label="SMTP host"><input className={inputCls} value={form.smtpHost} onChange={(e) => set('smtpHost', e.target.value)} placeholder="smtp.example.com" /></Field>
              <Field label="SMTP port" hint="Usually 587 (TLS) or 465 (SSL)."><input type="number" className={inputCls} value={form.smtpPort} onChange={(e) => set('smtpPort', e.target.value)} placeholder="587" /></Field>
              <Field label="Encryption">
                <select className={inputCls} value={form.smtpEncryption || 'tls'} onChange={(e) => set('smtpEncryption', e.target.value)}>
                  <option value="tls">TLS (STARTTLS)</option><option value="ssl">SSL</option><option value="none">None</option>
                </select>
              </Field>
              <Field label="Username"><input className={inputCls} value={form.smtpUsername} onChange={(e) => set('smtpUsername', e.target.value)} autoComplete="off" /></Field>
              <Field label="Password" hint={saved.hasSmtpPassword ? 'A password is saved. Leave blank to keep it.' : 'No password saved yet.'}>
                <input type="password" className={inputCls} value={smtpPassword} onChange={(e) => setSmtpPassword(e.target.value)} autoComplete="new-password" placeholder={saved.hasSmtpPassword ? '••••••••' : ''} />
              </Field>
              <Field label="Mail from name" hint="Leave blank to use the website name."><input className={inputCls} value={form.smtpMailFromName} onChange={(e) => set('smtpMailFromName', e.target.value)} /></Field>
              <Field label="Mail from address"><input type="email" className={inputCls} value={form.smtpMailFromAddress} onChange={(e) => set('smtpMailFromAddress', e.target.value)} placeholder="support@example.com" /></Field>
            </div>
          </SettingCard>
          <SettingCard title="Send a test email" icon={<Send className="h-5 w-5 text-emerald-400" />}>
            <div className="flex flex-col sm:flex-row gap-3">
              <input type="email" className={`${inputCls} sm:max-w-sm`} value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="you@example.com" />
              <button type="button" onClick={test} disabled={testing || !testTo.trim()}
                className="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2 rounded-md text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed">
                {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{testing ? 'Sending…' : 'Send test'}
              </button>
            </div>
            <p className={hintCls}>Uses the saved settings above. Password reset codes are sent the same way.</p>
          </SettingCard>
        </>
      )}

      {/* Save bar */}
      <div className="sticky bottom-0 mt-6 -mx-6 px-6 py-3 bg-[#1E252C]/95 backdrop-blur border-t border-[#2F3944] flex items-center justify-end gap-3">
        <span className={`text-sm mr-auto ${dirty ? 'text-amber-300' : 'text-[#6B7280]'}`}>{dirty ? 'You have unsaved changes' : 'All changes saved'}</span>
        {dirty && !saving && (
          <button type="button" onClick={reset} className="inline-flex items-center gap-2 text-[#A5AFC4] hover:text-white px-4 py-2 rounded-md text-sm"><RotateCcw className="h-4 w-4" />Discard</button>
        )}
        <button type="button" onClick={save} disabled={saving || !dirty}
          className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-md flex items-center gap-2 text-sm font-medium shadow-md disabled:opacity-50 disabled:cursor-not-allowed">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}{saving ? 'Saving…' : 'Save settings'}
        </button>
      </div>
    </div>
  );
};

export default SiteSettings;

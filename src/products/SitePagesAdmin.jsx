// Admin → Site pages: the text pages of the public website (About us, Refer a friend, Terms of
// service, Disclaimer, Privacy policy, Cookies policy). Markdown, with a live preview.
// "{site}" is replaced by the website name. Each page starts with a draft until you save your own.
import { useEffect, useMemo, useState } from 'react';
import { FileText, Save, RotateCcw, Eye, Pencil, ExternalLink } from 'lucide-react';
import { useApi, useLoad, useAction, Page, Card, Badge, Button, Field, inputCls, Loading, ErrorBox } from './kit';
import { renderMarkdown } from '../lib/markdown';

const SITE = (import.meta.env.VITE_SITE_URL || '').replace(/\/$/, '');
const PATHS = { about: '/about', refer: '/refer', terms: '/legal/terms', disclaimer: '/legal/disclaimer', privacy: '/legal/privacy', cookies: '/legal/cookies' };
const NAMES = { about: 'About us', refer: 'Refer a friend', terms: 'Terms of service', disclaimer: 'Disclaimer', privacy: 'Privacy policy', cookies: 'Cookies policy' };

export default function SitePagesAdmin() {
  const api = useApi();
  const { busy, run } = useAction();
  const pages = useLoad(() => api.get('/admin/site-pages').then((r) => r.data.data), []);
  const [slug, setSlug] = useState('about');
  const [form, setForm] = useState(null);
  const [view, setView] = useState('edit');
  const current = useMemo(() => (pages.data || []).find((p) => p.slug === slug), [pages.data, slug]);
  useEffect(() => { if (current) setForm({ title: current.title, summary: current.summary || '', body: current.body }); }, [current]);
  const dirty = !!(form && current && (form.title !== current.title || form.summary !== (current.summary || '') || form.body !== current.body));
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const pick = (s) => {
    if (dirty && !window.confirm('Leave this page without saving your changes?')) return;
    setSlug(s); setView('edit');
  };
  const save = () => run('save', () => api.put(`/admin/site-pages/${slug}`, form), (r) => r.data.message).then((r) => { if (r) pages.reload(); });
  const reset = () => {
    if (!window.confirm(`Replace ${NAMES[slug]} with the starter text? Your saved text for this page will be removed.`)) return;
    run('reset', () => api.post(`/admin/site-pages/${slug}/reset`), (r) => r.data.message).then((r) => { if (r) pages.reload(); });
  };

  return (
    <Page title="Site pages" subtitle="Text pages of the public website. Use {site} for your website name." icon={FileText}>
      {pages.loading && !pages.data ? <Loading /> : pages.error ? <ErrorBox message={pages.error} onRetry={pages.reload} /> : (
        <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          <Card pad={false} className="self-start">
            <ul className="p-2">
              {(pages.data || []).map((p) => (
                <li key={p.slug}>
                  <button type="button" onClick={() => pick(p.slug)} className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 ${p.slug === slug ? 'bg-blue-500/15 text-white' : 'text-[#C9D1DD] hover:bg-white/5'}`}>
                    <span className="text-[13px]">{NAMES[p.slug] || p.title}</span>
                    {p.edited ? <Badge tone="green">Saved</Badge> : <Badge tone="amber">Draft</Badge>}
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          {form && (
            <Card title={NAMES[slug]} actions={(
              <div className="flex items-center gap-2">
                {SITE && <a href={`${SITE}${PATHS[slug]}`} target="_blank" rel="noreferrer" className="text-[11px] text-blue-400 hover:underline inline-flex items-center gap-1">Open on site<ExternalLink size={12} /></a>}
                <Button size="sm" variant="secondary" onClick={() => setView((v) => (v === 'edit' ? 'preview' : 'edit'))}>{view === 'edit' ? <><Eye size={12} />Preview</> : <><Pencil size={12} />Edit</>}</Button>
              </div>
            )}>
              <div className="p-4 pt-2 space-y-3">
                {!current?.edited && <p className="text-[12px] text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">This page shows starter text. Review it (legal pages especially, with your adviser) and save your own version.</p>}
                {view === 'edit' ? (
                  <>
                    <Field label="Title"><input className={inputCls} value={form.title} maxLength={120} onChange={set('title')} /></Field>
                    <Field label="Short summary (under the title)"><input className={inputCls} value={form.summary} maxLength={300} onChange={set('summary')} /></Field>
                    <Field label="Text (Markdown: ## heading, **bold**, - list, [link](https://…))">
                      <textarea className={`${inputCls} h-auto py-2 min-h-[420px] font-mono text-[12px] leading-relaxed`} value={form.body} onChange={set('body')} />
                    </Field>
                  </>
                ) : (
                  <div className="rounded-xl border border-[#2F3944] bg-[#1E252C] p-5">
                    <h2 className="text-xl font-semibold text-white">{form.title}</h2>
                    {form.summary && <p className="text-sm text-[#8C96A8] mt-1">{form.summary}</p>}
                    <div className="blog-prose mt-4 text-[13px] text-[#C9D1DD] leading-relaxed" dangerouslySetInnerHTML={{ __html: renderMarkdown(form.body) }} />
                  </div>
                )}
                <div className="flex flex-wrap justify-between gap-2 pt-1">
                  <Button variant="secondary" busy={busy === 'reset'} disabled={!current?.edited || !!busy} onClick={reset}><RotateCcw size={13} />Use starter text</Button>
                  <Button busy={busy === 'save'} disabled={!dirty || !!busy} onClick={save}><Save size={13} />Save page</Button>
                </div>
              </div>
            </Card>
          )}
        </div>
      )}
    </Page>
  );
}

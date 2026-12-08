// Testimonials: real customer quotes shown in the "In our customers' words" section of the public
// home page. Only published ones show; the section is hidden while there are none.
import { useState } from 'react';
import { MessageSquareQuote, Plus, Pencil, Trash2, Eye, EyeOff, Check, Star, ExternalLink } from 'lucide-react';
import { useApi, useLoad, useAction, Page, Card, Badge, Button, Field, inputCls, Loading, Empty, ErrorBox, Modal } from './kit';

const SITE = (import.meta.env.VITE_SITE_URL || '').replace(/\/$/, '');
const pick = (t) => ({ name: t.name, role: t.role || '', quote: t.quote, rating: t.rating || 5, published: !!t.published, sortOrder: t.sortOrder || 0 });

function Stars({ value, onChange }) {
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" disabled={!onChange} onClick={() => onChange?.(n)} aria-label={`${n} star${n > 1 ? 's' : ''}`}
          className={onChange ? 'cursor-pointer' : 'cursor-default'}>
          <Star size={onChange ? 18 : 12} className={n <= value ? 'text-amber-400 fill-amber-400' : 'text-[#4B5563]'} />
        </button>
      ))}
    </div>
  );
}

function TestimonialForm({ initial, onClose, onSaved }) {
  const api = useApi();
  const { busy, run } = useAction();
  const [f, setF] = useState(initial ? pick(initial) : { name: '', role: '', quote: '', rating: 5, published: true, sortOrder: 0 });
  const [error, setError] = useState('');
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const save = () => {
    setError('');
    if (!f.name.trim()) return setError('Enter the customer’s name');
    if (f.quote.trim().length < 10) return setError('Enter what the customer said (at least 10 characters)');
    run('save', () => (initial ? api.put(`/admin/testimonials/${initial._id}`, f) : api.post('/admin/testimonials', f)), (r) => r.data.message)
      .then((r) => { if (r) { onSaved(); onClose(); } });
  };
  return (
    <Modal open title={initial ? 'Edit testimonial' : 'New testimonial'} onClose={() => busy !== 'save' && onClose()}
      footer={<><Button variant="secondary" disabled={busy === 'save'} onClick={onClose}>Cancel</Button><Button busy={busy === 'save'} onClick={save}><Check size={13} />{initial ? 'Save' : 'Add testimonial'}</Button></>}>
      <div className="space-y-3">
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Customer name"><input className={inputCls} value={f.name} onChange={set('name')} maxLength={80} placeholder="e.g. Daniel K." /></Field>
          <Field label="Label (optional)"><input className={inputCls} value={f.role} onChange={set('role')} maxLength={80} placeholder="e.g. Trader since 2024" /></Field>
        </div>
        <Field label="What they said" hint={`${f.quote.length}/600`}>
          <textarea className={`${inputCls} h-auto py-2 min-h-[120px]`} value={f.quote} onChange={set('quote')} maxLength={600} placeholder="Paste the customer’s own words." />
        </Field>
        <div className="grid grid-cols-3 gap-3 items-end">
          <Field label="Rating"><div className="h-9 flex items-center"><Stars value={f.rating} onChange={(n) => setF((s) => ({ ...s, rating: n }))} /></div></Field>
          <Field label="Status">
            <select className={inputCls} value={f.published ? 'published' : 'draft'} onChange={(e) => setF((s) => ({ ...s, published: e.target.value === 'published' }))}>
              <option value="published">Published</option><option value="draft">Draft (hidden)</option>
            </select>
          </Field>
          <Field label="Order (lower first)"><input type="number" className={inputCls} value={f.sortOrder} onChange={set('sortOrder')} /></Field>
        </div>
        <p className="text-[11px] text-[#6B7280]">Only add feedback a real customer gave. Published testimonials appear on the public home page.</p>
        {error && <p className="text-xs text-red-400">{error}</p>}
      </div>
    </Modal>
  );
}

export default function TestimonialsAdmin() {
  const api = useApi();
  const { busy, run } = useAction();
  const list = useLoad(() => api.get('/admin/testimonials').then((r) => r.data.data), []);
  const [form, setForm] = useState(null);       // 'new' | testimonial
  const [confirm, setConfirm] = useState(null); // testimonial
  const rows = list.data || [];
  const live = rows.filter((t) => t.published).length;

  const togglePublish = (t) => run(`pub-${t._id}`, () => api.put(`/admin/testimonials/${t._id}`, { ...pick(t), published: !t.published }).then(list.reload),
    t.published ? 'Testimonial hidden' : 'Testimonial published');
  const remove = () => run('del', () => api.delete(`/admin/testimonials/${confirm._id}`).then((r) => { setConfirm(null); list.reload(); return r; }), (r) => r.data.message);

  return (
    <Page title="Testimonials" subtitle="Customer quotes for the home page. The section only shows when at least one is published." icon={MessageSquareQuote}
      actions={<>
        {SITE && <a href={`${SITE}/`} target="_blank" rel="noreferrer"><Button variant="secondary"><ExternalLink size={13} />View site</Button></a>}
        <Button onClick={() => setForm('new')}><Plus size={13} />New testimonial</Button>
      </>}>
      {list.error && <ErrorBox message={list.error} onRetry={list.reload} />}
      {list.loading && !list.data ? <Loading /> : !rows.length ? (
        <Card><Empty icon={MessageSquareQuote} title="No testimonials yet" text="Add feedback from real customers. Until one is published, the home page skips this section." /></Card>
      ) : (
        <Card title={`${rows.length} testimonial${rows.length > 1 ? 's' : ''} · ${live} published`}>
          <ul className="grid md:grid-cols-2 gap-3">
            {rows.map((t) => (
              <li key={t._id} className="rounded-xl border border-[#2F3944] p-4 flex flex-col">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm text-white font-medium truncate">{t.name}</p>
                    {t.role && <p className="text-[11px] text-[#8C96A8] truncate">{t.role}</p>}
                  </div>
                  <Badge tone={t.published ? 'green' : 'gray'}>{t.published ? 'published' : 'draft'}</Badge>
                </div>
                <div className="mt-2"><Stars value={t.rating} /></div>
                <p className="text-xs text-[#C9D1DC] mt-2 line-clamp-4 flex-1">“{t.quote}”</p>
                <div className="flex flex-wrap gap-1.5 mt-3">
                  <Button size="sm" variant="secondary" onClick={() => setForm(t)}><Pencil size={12} />Edit</Button>
                  <Button size="sm" variant="secondary" busy={busy === `pub-${t._id}`} disabled={!!busy} onClick={() => togglePublish(t)}>
                    {t.published ? <><EyeOff size={12} />Unpublish</> : <><Eye size={12} />Publish</>}
                  </Button>
                  <Button size="sm" variant="danger" disabled={!!busy} onClick={() => setConfirm(t)}><Trash2 size={12} />Delete</Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {form && <TestimonialForm initial={form === 'new' ? null : form} onClose={() => setForm(null)} onSaved={list.reload} />}
      {confirm && (
        <Modal open title="Delete this testimonial?" onClose={() => busy !== 'del' && setConfirm(null)}
          footer={<><Button variant="secondary" disabled={busy === 'del'} onClick={() => setConfirm(null)}>Cancel</Button><Button variant="danger" busy={busy === 'del'} onClick={remove}><Trash2 size={12} />Delete</Button></>}>
          <p className="text-xs text-[#A5AFC4]">The quote from {confirm.name} is deleted. This cannot be undone.</p>
          <p className="text-[11px] text-[#6B7280] mt-2">To take it off the site for now, unpublish it instead.</p>
        </Modal>
      )}
    </Page>
  );
}

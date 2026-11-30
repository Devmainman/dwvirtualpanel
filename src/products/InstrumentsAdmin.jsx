// Markets: the forex, commodities, indices, bonds, ETFs and futures users can trade on the
// Trade screen. Prices are live from Yahoo Finance; add a market by its Yahoo symbol.
import { useMemo, useState } from 'react';
import { Globe2, Plus, Pencil, Trash2, Search as SearchIcon, RefreshCw } from 'lucide-react';
import { Page, Card, Button, Field, Toggle, Tabs, Table, Badge, Modal, inputCls, Loading, ErrorBox, Empty, useApi, useLoad, useAction, num } from './kit';

const blank = { symbol: '', name: '', category: 'commodities', sourceSymbol: '', maxLeverage: 20, enabled: true };

function MarketForm({ initial, categories, onClose, onSaved }) {
  const api = useApi();
  const { busy, run } = useAction();
  const [f, setF] = useState(initial ? { ...blank, ...initial } : blank);
  const [check, setCheck] = useState(null);
  const set = (k) => (e) => { const v = e?.target ? e.target.value : e; setF((s) => ({ ...s, [k]: v })); if (k === 'sourceSymbol') setCheck(null); };

  const lookup = () => run('check', async () => {
    const r = await api.post('/admin/instruments/check', { sourceSymbol: f.sourceSymbol.trim() });
    setCheck(r.data.data);
    if (!f.name && r.data.data.name) setF((s) => ({ ...s, name: r.data.data.name }));
    return r;
  });
  const save = () => run('save', async () => {
    const body = { symbol: f.symbol, name: f.name, category: f.category, sourceSymbol: f.sourceSymbol.trim(), maxLeverage: Number(f.maxLeverage), enabled: f.enabled };
    const r = initial ? await api.patch(`/admin/instruments/${initial._id}`, body) : await api.post('/admin/instruments', body);
    onSaved();
    onClose();
    return r;
  }, initial ? `${f.symbol} saved` : `${f.symbol.toUpperCase()} added`);
  const remove = () => {
    if (!window.confirm(`Remove ${initial.symbol}? Users will no longer see it. This cannot be undone.`)) return;
    run('delete', () => api.delete(`/admin/instruments/${initial._id}`).then((r) => { onSaved(); onClose(); return r; }), (r) => r.data.message);
  };

  return (
    <Modal open title={initial ? `Edit · ${initial.symbol}` : 'Add a market'} onClose={onClose}
      footer={<>
        {initial && <Button variant="danger" className="mr-auto" busy={busy === 'delete'} disabled={!!busy} onClick={remove}><Trash2 size={13} />Remove</Button>}
        <Button variant="secondary" disabled={!!busy} onClick={onClose}>Cancel</Button>
        <Button busy={busy === 'save'} disabled={!!busy || !f.symbol || !f.name || !f.sourceSymbol} onClick={save}>{initial ? 'Save' : 'Add market'}</Button>
      </>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Price source (Yahoo Finance symbol)" className="col-span-2" hint="Find it on finance.yahoo.com, e.g. GC=F (gold), ^GSPC (S&P 500), EURUSD=X, SPY.">
          <div className="flex gap-2">
            <input className={inputCls} value={f.sourceSymbol} onChange={set('sourceSymbol')} placeholder="GC=F" />
            <Button variant="secondary" busy={busy === 'check'} disabled={!!busy || !f.sourceSymbol.trim()} onClick={lookup}><SearchIcon size={13} />Check</Button>
          </div>
        </Field>
        {check && (
          <p className="col-span-2 -mt-1 text-xs text-emerald-400">Live price found: {num(check.price, 6)} {check.currency}{check.name ? ` · ${check.name}` : ''}</p>
        )}
        <Field label="Symbol users see" hint="e.g. XAU/USD, US500, SPY">
          <input className={inputCls} value={f.symbol} onChange={set('symbol')} placeholder="XAU/USD" />
        </Field>
        <Field label="Category">
          <select className={inputCls} value={f.category} onChange={set('category')}>
            {Object.entries(categories).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Field>
        <Field label="Name" className="col-span-2"><input className={inputCls} value={f.name} onChange={set('name')} placeholder="Gold" /></Field>
        <Field label="Max leverage" hint="1 to 100. Users can't open trades above this.">
          <input type="number" min="1" max="100" className={inputCls} value={f.maxLeverage} onChange={set('maxLeverage')} />
        </Field>
        <div className="flex items-end pb-1"><Toggle checked={f.enabled} onChange={(v) => setF((s) => ({ ...s, enabled: v }))} label="Available to users" /></div>
      </div>
    </Modal>
  );
}

export default function InstrumentsAdmin() {
  const api = useApi();
  const { busy, run } = useAction();
  const { data, loading, error, reload } = useLoad(() => api.get('/admin/instruments').then((r) => r.data.data), [api]);
  const [tab, setTab] = useState('all');
  const [editing, setEditing] = useState(null); // null | 'new' | row

  const categories = data?.categories || {};
  const rows = useMemo(() => (data?.instruments || []).filter((r) => tab === 'all' || r.category === tab), [data, tab]);
  const counts = useMemo(() => Object.fromEntries(Object.keys(categories).map((k) => [k, (data?.instruments || []).filter((r) => r.category === k).length])), [data, categories]);

  const toggle = (r) => run(`t-${r._id}`, async () => {
    const res = await api.patch(`/admin/instruments/${r._id}`, { enabled: !r.enabled });
    reload();
    return res;
  }, `${r.symbol} ${r.enabled ? 'switched off' : 'switched on'}`);

  const columns = [
    { key: 'symbol', label: 'Market', render: (r) => <div><p className="font-semibold">{r.symbol}</p><p className="text-[10px] text-[#8C96A8]">{r.name}</p></div> },
    { key: 'category', label: 'Category', render: (r) => categories[r.category] || r.category },
    { key: 'sourceSymbol', label: 'Price source', render: (r) => <span className="font-mono text-[11px] text-[#A5AFC4]">{r.sourceSymbol}</span> },
    { key: 'price', label: 'Live price', align: 'right', render: (r) => (r.quote ? <span>{num(r.quote.price, 5)} <span className="text-[10px] text-[#8C96A8]">{r.currency}</span></span> : <span className="text-[#6B7280]">{r.enabled ? 'unavailable' : '—'}</span>) },
    { key: 'change', label: 'Today', align: 'right', render: (r) => (r.quote?.change != null ? <span className={r.quote.change >= 0 ? 'text-emerald-400' : 'text-red-400'}>{r.quote.change >= 0 ? '+' : ''}{r.quote.change}%</span> : '—') },
    { key: 'state', label: 'Market', render: (r) => (!r.quote ? '—' : r.quote.marketOpen ? <Badge tone="success">Open</Badge> : <Badge>Closed</Badge>) },
    { key: 'maxLeverage', label: 'Max lev.', align: 'right', render: (r) => `${r.maxLeverage}×` },
    { key: 'enabled', label: 'Available', render: (r) => <div onClick={(e) => e.stopPropagation()}><Toggle checked={r.enabled} disabled={busy === `t-${r._id}`} onChange={() => toggle(r)} /></div> },
    { key: 'edit', label: '', align: 'right', render: () => <Pencil size={13} className="inline text-[#8C96A8]" /> }
  ];

  return (
    <Page title="Tradable markets" subtitle="Forex, commodities, indices, bonds, ETFs and futures on the Trade screen. Prices are live." icon={Globe2}
      actions={<>
        <Button variant="secondary" disabled={loading} onClick={reload}><RefreshCw size={13} />Refresh prices</Button>
        <Button onClick={() => setEditing('new')}><Plus size={13} />Add market</Button>
      </>}>
      {loading && !data ? <Loading /> : error ? <ErrorBox message={error} onRetry={reload} /> : (
        <>
          <Tabs value={tab} onChange={setTab} tabs={[{ value: 'all', label: `All (${data.instruments.length})` }, ...Object.entries(categories).map(([k, l]) => ({ value: k, label: `${l} (${counts[k] || 0})` }))]} />
          <Card pad>
            <Table columns={columns} rows={rows} onRowClick={(r) => setEditing(r)} empty={<Empty icon={Globe2} title="No markets in this category" text="Add one with its Yahoo Finance symbol." />} />
          </Card>
        </>
      )}
      {editing && <MarketForm initial={editing === 'new' ? null : editing} categories={categories} onClose={() => setEditing(null)} onSaved={reload} />}
    </Page>
  );
}

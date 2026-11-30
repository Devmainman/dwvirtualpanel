// NFTs: list items for users to buy, edit or delete them, see every NFT sale, and set the
// marketplace switch and resale fee. API: /api/admin/nfts.
import { useState } from 'react';
import { Hexagon, Plus, Trash2, Upload, Save } from 'lucide-react';
import { Page, Card, Stat, Button, Field, Toggle, Tabs, Table, Pager, Badge, Modal, inputCls, Loading, ErrorBox, Empty, SearchBox, useApi, useLoad, useAction, money, date } from './kit';
import { STATIC_BASE_URL } from '../api/config';

const img = (u) => (!u ? '' : /^https?:/.test(u) ? u : `${STATIC_BASE_URL}${u}`);
const blank = { name: '', collectionName: '', description: '', price: '', chain: '', tokenId: '', image: '', hidden: false };

function NftForm({ initial, base, onClose, onSaved }) {
  const api = useApi();
  const { busy, run } = useAction();
  const [f, setF] = useState(initial ? { ...blank, ...initial, hidden: initial.status === 'hidden' } : blank);
  const [file, setFile] = useState(null);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e?.target ? e.target.value : e }));
  const owned = !!initial?.owner;
  const preview = file ? URL.createObjectURL(file) : img(f.image);

  const save = () => run('save', async () => {
    const fields = { name: f.name, collectionName: f.collectionName, description: f.description, price: f.price, chain: f.chain, tokenId: f.tokenId };
    if (!owned) fields.hidden = f.hidden;
    if (!file && f.image) fields.image = f.image;
    let body = fields;
    if (file) { body = new FormData(); Object.entries(fields).forEach(([k, v]) => body.append(k, String(v ?? ''))); body.append('image', file); }
    const r = initial ? await api.patch(`/admin/nfts/${initial._id}`, body) : await api.post('/admin/nfts', body);
    onSaved(); onClose();
    return r;
  }, (r) => r.data.message);
  const remove = () => {
    if (!window.confirm(`Delete ${initial.name}? It will be removed from the marketplace. This cannot be undone.`)) return;
    run('delete', () => api.delete(`/admin/nfts/${initial._id}`).then((r) => { onSaved(); onClose(); return r; }), (r) => r.data.message);
  };

  return (
    <Modal open wide title={initial ? `Edit · ${initial.name}` : 'List an NFT'} onClose={onClose}
      footer={<>
        {initial && !owned && <Button variant="danger" className="mr-auto" busy={busy === 'delete'} disabled={!!busy} onClick={remove}><Trash2 size={13} />Delete</Button>}
        <Button variant="secondary" disabled={!!busy} onClick={onClose}>Cancel</Button>
        <Button busy={busy === 'save'} disabled={!!busy || !f.name || !f.collectionName || !f.price || (!file && !f.image)} onClick={save}>{initial ? 'Save' : 'List NFT'}</Button>
      </>}>
      <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-4">
        <div className="space-y-2">
          <div className="aspect-square rounded-xl overflow-hidden border border-[#2F3944] bg-[#22282E] flex items-center justify-center">
            {preview ? <img src={preview} alt="" className="w-full h-full object-cover" /> : <Hexagon className="text-[#3A4451]" size={36} />}
          </div>
          <label className="w-full inline-flex items-center justify-center gap-1.5 cursor-pointer bg-[#303943] hover:bg-[#3A4451] text-[#DDE3EC] h-8 rounded-lg text-xs font-medium">
            <Upload size={13} />{preview ? 'Replace image' : 'Upload image'}
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => { const x = e.target.files?.[0]; if (x) setFile(x); e.target.value = ''; }} />
          </label>
          <input className={inputCls} value={file ? '' : f.image} disabled={!!file} onChange={set('image')} placeholder="…or paste an https:// image link" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Name" className="col-span-2"><input className={inputCls} value={f.name} onChange={set('name')} placeholder="Cosmic Ape #412" /></Field>
          <Field label="Collection"><input className={inputCls} value={f.collectionName} onChange={set('collectionName')} placeholder="Cosmic Apes" /></Field>
          <Field label={`Price (${base})`} hint={owned ? 'Used to value it in the owner’s Assets.' : 'What users pay to buy it.'}><input type="number" min="0" step="any" className={inputCls} value={f.price} onChange={set('price')} /></Field>
          <Field label="Chain (optional)"><input className={inputCls} value={f.chain} onChange={set('chain')} placeholder="Ethereum" /></Field>
          <Field label="Token ID (optional)"><input className={inputCls} value={f.tokenId} onChange={set('tokenId')} /></Field>
          <Field label="Description" className="col-span-2"><textarea className={`${inputCls} !h-24 py-2`} value={f.description} onChange={set('description')} /></Field>
          {owned
            ? <p className="col-span-2 text-xs text-[#8C96A8]">Owned by {initial.owner.name} ({initial.owner.email}). It can’t be hidden or deleted while a user owns it.</p>
            : <div className="col-span-2"><Toggle checked={!f.hidden} onChange={(v) => setF((s) => ({ ...s, hidden: !v }))} label="Show on the marketplace" /></div>}
        </div>
      </div>
    </Modal>
  );
}

function Items({ data, reload, base, page, setPage, status, setStatus, search, setSearch }) {
  const [editing, setEditing] = useState(null);
  const tone = { available: 'success', owned: 'info', hidden: undefined };
  const columns = [
    { key: 'name', label: 'NFT', render: (r) => <div className="flex items-center gap-2.5"><img src={img(r.image)} alt="" className="w-9 h-9 rounded-lg object-cover bg-[#22282E]" /><div><p className="font-semibold">{r.name}</p><p className="text-[10px] text-[#8C96A8]">{r.collectionName}</p></div></div> },
    { key: 'price', label: 'Price', align: 'right', render: (r) => money(r.price, base) },
    { key: 'status', label: 'Status', render: (r) => <span className="inline-flex gap-1"><Badge tone={tone[r.status]}>{r.status === 'available' ? 'For sale' : r.status === 'owned' ? 'Owned' : 'Hidden'}</Badge>{r.forSale && <Badge tone="warning">Resale {money(r.salePrice, base)}</Badge>}</span> },
    { key: 'owner', label: 'Owner', render: (r) => (r.owner ? <div><p>{r.owner.name}</p><p className="text-[10px] text-[#8C96A8]">{r.owner.email}</p></div> : <span className="text-[#6B7280]">Marketplace</span>) },
    { key: 'sales', label: 'Sales', align: 'right', render: (r) => r.sales || 0 },
    { key: 'createdAt', label: 'Listed', render: (r) => date(r.createdAt) }
  ];
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <Tabs value={status} onChange={(s) => { setStatus(s); setPage(1); }} tabs={[{ value: '', label: 'All' }, { value: 'available', label: 'For sale' }, { value: 'owned', label: 'Owned' }, { value: 'resale', label: 'On resale' }, { value: 'hidden', label: 'Hidden' }]} />
        <div className="ml-auto w-full sm:w-64"><SearchBox value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search name or collection" /></div>
        <Button onClick={() => setEditing('new')}><Plus size={13} />List NFT</Button>
      </div>
      <Card>
        <Table columns={columns} rows={data.items} onRowClick={(r) => setEditing(r)} empty={<Empty icon={Hexagon} title="No NFTs here" text="List one with the button above." />} />
        <Pager page={page} total={data.total} limit={data.limit} onPage={setPage} />
      </Card>
      {editing && <NftForm initial={editing === 'new' ? null : editing} base={base} onClose={() => setEditing(null)} onSaved={reload} />}
    </>
  );
}

function Trades() {
  const api = useApi();
  const [page, setPage] = useState(1);
  const [kind, setKind] = useState('');
  const [search, setSearch] = useState('');
  const t = useLoad(() => api.get('/admin/nfts/transactions', { params: { page, kind: kind || undefined, search: search || undefined } }).then((r) => r.data.data), [page, kind, search]);
  const base = t.data?.baseCurrency || 'USD';
  const columns = [
    { key: 'item', label: 'NFT', render: (r) => <div className="flex items-center gap-2.5"><img src={img(r.image)} alt="" className="w-8 h-8 rounded-lg object-cover bg-[#22282E]" /><div><p className="font-semibold">{r.itemName}</p><p className="text-[10px] text-[#8C96A8]">{r.collectionName}</p></div></div> },
    { key: 'kind', label: 'Type', render: (r) => <Badge tone={r.kind === 'primary' ? 'success' : 'info'}>{r.kind === 'primary' ? 'Marketplace sale' : 'Resale'}</Badge> },
    { key: 'buyer', label: 'Buyer', render: (r) => (r.buyer ? <div><p>{r.buyer.name}</p><p className="text-[10px] text-[#8C96A8]">{r.buyer.email}</p></div> : '—') },
    { key: 'seller', label: 'Seller', render: (r) => (r.seller ? <div><p>{r.seller.name}</p><p className="text-[10px] text-[#8C96A8]">{r.seller.email}</p></div> : <span className="text-[#8C96A8]">Marketplace</span>) },
    { key: 'price', label: 'Price', align: 'right', render: (r) => money(r.price, r.baseCurrency || base) },
    { key: 'fee', label: 'Fee', align: 'right', render: (r) => (r.fee ? money(r.fee, r.baseCurrency || base) : '—') },
    { key: 'paid', label: 'Buyer paid', align: 'right', render: (r) => money(r.buyerPaid, r.buyerCurrency) },
    { key: 'createdAt', label: 'Date', render: (r) => date(r.createdAt) }
  ];
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <Tabs value={kind} onChange={(k) => { setKind(k); setPage(1); }} tabs={[{ value: '', label: 'All' }, { value: 'primary', label: 'Marketplace sales' }, { value: 'resale', label: 'Resales' }]} />
        <div className="ml-auto w-full sm:w-64"><SearchBox value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search NFT or collection" /></div>
      </div>
      <Card>
        {t.error && <ErrorBox message={t.error} onRetry={t.reload} />}
        {t.loading && !t.data ? <Loading /> : t.data && (
          <>
            <Table columns={columns} rows={t.data.items} empty={<Empty icon={Hexagon} title="No NFT sales yet" />} />
            <Pager page={page} total={t.data.total} limit={t.data.limit} onPage={setPage} />
          </>
        )}
      </Card>
    </>
  );
}

function Settings({ settings, reload }) {
  const api = useApi();
  const { busy, run } = useAction();
  const [enabled, setEnabled] = useState(settings.enabled);
  const [fee, setFee] = useState(String(settings.resaleFeePercent));
  const save = () => run('save', async () => { const r = await api.put('/admin/nfts/settings', { enabled, resaleFeePercent: fee }); reload(); return r; }, 'NFT settings saved');
  return (
    <Card title="Marketplace settings">
      <div className="grid sm:grid-cols-2 gap-4 max-w-2xl">
        <div className="sm:col-span-2"><Toggle checked={enabled} onChange={setEnabled} label="Marketplace open (users can buy and list NFTs)" /></div>
        <Field label="Resale fee (%)" hint="Taken from the seller when one user buys from another. 0 to 50."><input type="number" min="0" max="50" step="any" className={inputCls} value={fee} onChange={(e) => setFee(e.target.value)} /></Field>
      </div>
      <div className="mt-4"><Button busy={busy === 'save'} disabled={!!busy} onClick={save}><Save size={13} />Save settings</Button></div>
    </Card>
  );
}

export default function NftAdmin() {
  const api = useApi();
  const [tab, setTab] = useState('items');
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const d = useLoad(() => api.get('/admin/nfts', { params: { page, status: status || undefined, search: search || undefined } }).then((r) => r.data.data), [page, status, search]);
  const base = d.data?.baseCurrency || 'USD';
  const s = d.data?.stats;
  return (
    <Page title="NFTs" subtitle="List NFTs for users to buy, manage them and follow every sale." icon={Hexagon}>
      {d.error && !d.data ? <ErrorBox message={d.error} onRetry={d.reload} /> : !d.data ? <Loading /> : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            <Stat i={0} label="For sale" value={s.available} hint={`${s.hidden} hidden`} />
            <Stat i={1} label="Owned by users" value={s.owned} hint={`${s.onResale} on resale`} />
            <Stat i={2} label="Sales volume" value={money(s.volume, base)} hint={`${s.trades} sales`} />
            <Stat i={3} label="Resale fees earned" value={money(s.fees, base)} />
          </div>
          <Tabs value={tab} onChange={setTab} tabs={[{ value: 'items', label: 'NFTs' }, { value: 'trades', label: 'Transactions' }, { value: 'settings', label: 'Settings' }]} />
          {tab === 'items' && <Items data={d.data} reload={d.reload} base={base} page={page} setPage={setPage} status={status} setStatus={setStatus} search={search} setSearch={setSearch} />}
          {tab === 'trades' && <Trades />}
          {tab === 'settings' && <Settings settings={d.data.settings} reload={d.reload} />}
        </>
      )}
    </Page>
  );
}

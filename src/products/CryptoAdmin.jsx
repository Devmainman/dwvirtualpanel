// Crypto Deposit System (admin): every supported coin with its live price, deposit
// address, on/off and bulk actions, the master switch, and the crypto deposit review queue.
import { useEffect, useMemo, useState } from 'react';
import { Bitcoin, Pencil, Check, X, Power, Receipt, Copy as CopyIcon, ExternalLink, ArrowLeftRight } from 'lucide-react';
import {
  useApi, useLoad, useAction, money, date, who, Page, Card, Badge, Button, Field, inputCls,
  Tabs, SearchBox, Loading, Empty, ErrorBox, Table, Pager, Modal, Toggle
} from './kit';
import { STATIC_BASE_URL } from '../api/config';

const fileUrl = (p) => (p ? (/^https?:/.test(p) ? p : `${STATIC_BASE_URL}${p}`) : '');
const usd = (n) => (n == null ? '—' : n >= 1 ? `$${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}` : `$${Number(n).toPrecision(4)}`);

export function CoinIcon({ symbol, icon, size = 28 }) {
  const [broken, setBroken] = useState(!icon);
  if (broken) {
    return <span className="rounded-full bg-[#303943] text-[#DDE3EC] font-semibold flex items-center justify-center shrink-0" style={{ width: size, height: size, fontSize: size * 0.36 }}>{symbol.slice(0, 3)}</span>;
  }
  return <img src={icon} alt="" width={size} height={size} loading="lazy" className="rounded-full shrink-0 bg-white/5" onError={() => setBroken(true)} />;
}

function AssetEditor({ asset, onClose, onSaved }) {
  const api = useApi();
  const { busy, run } = useAction();
  const [f, setF] = useState({ depositAddress: asset.depositAddress || '', depositMemo: asset.depositMemo || '', network: asset.network || '', minDeposit: asset.minDeposit ?? 0, enabled: asset.enabled });
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const save = () => run('save', () => api.put(`/admin/crypto/assets/${asset.symbol}`, f).then((r) => { onSaved(); onClose(); return r; }), (r) => r.data.message);
  return (
    <Modal open title={<span className="flex items-center gap-2"><CoinIcon symbol={asset.symbol} icon={asset.icon} size={22} />{asset.name} ({asset.symbol})</span>} onClose={() => busy !== 'save' && onClose()}
      footer={<><Button variant="secondary" disabled={busy === 'save'} onClick={onClose}>Cancel</Button><Button busy={busy === 'save'} onClick={save}><Check size={13} />Save</Button></>}>
      <div className="space-y-3">
        <p className="text-[11px] text-[#8C96A8]">Live price {usd(asset.priceUsd)}{asset.change24h != null ? ` · ${asset.change24h >= 0 ? '+' : ''}${asset.change24h.toFixed(2)}% 24h` : ''}</p>
        <Field label="Deposit wallet address" hint="Users send their deposits here. Double-check it: crypto sent to a wrong address is lost.">
          <input className={`${inputCls} font-mono`} value={f.depositAddress} onChange={set('depositAddress')} placeholder={`Your ${asset.symbol} address`} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Network"><input className={inputCls} value={f.network} onChange={set('network')} placeholder="e.g. ERC-20" /></Field>
          <Field label={`Minimum deposit (${asset.symbol})`}><input type="number" step="any" className={inputCls} value={f.minDeposit} onChange={set('minDeposit')} /></Field>
        </div>
        <Field label="Memo / tag (optional)" hint="Only for coins that need one (XRP, XLM, EOS, ...)."><input className={`${inputCls} font-mono`} value={f.depositMemo} onChange={set('depositMemo')} /></Field>
        <Toggle checked={f.enabled} onChange={(v) => setF((s) => ({ ...s, enabled: v }))} label={f.enabled ? 'Enabled for users' : 'Disabled'} />
        {f.enabled && !f.depositAddress && <p className="text-[11px] text-amber-400">Users see this coin in their wallets but can't deposit it until it has an address.</p>}
      </div>
    </Modal>
  );
}

/** Settings → Deposit Settings → Crypto Deposit System */
export function CryptoDepositSettings() {
  const api = useApi();
  const { busy, run } = useAction();
  const d = useLoad(() => api.get('/admin/crypto/assets').then((r) => r.data.data), []);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState(new Set());
  const [edit, setEdit] = useState(null);
  const [fee, setFee] = useState(null);
  useEffect(() => { const t = setInterval(() => document.visibilityState === 'visible' && d.reload(), 30000); return () => clearInterval(t); }, [d.reload]);
  const data = d.data;
  const rows = useMemo(() => (data?.assets || []).filter((a) =>
    (filter === 'all' || (filter === 'on' ? a.enabled : filter === 'off' ? !a.enabled : !a.depositAddress && a.enabled))
    && (!q || a.symbol.toLowerCase().includes(q.toLowerCase()) || a.name.toLowerCase().includes(q.toLowerCase()))), [data, q, filter]);
  const allSelected = rows.length > 0 && rows.every((a) => selected.has(a.symbol));
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(rows.map((a) => a.symbol)));
  const toggleOne = (s) => setSelected((cur) => { const n = new Set(cur); if (n.has(s)) n.delete(s); else n.add(s); return n; });
  const after = (r) => { d.reload(); return r; };
  const bulk = (enabled) => run(`bulk-${enabled}`, () => api.post('/admin/crypto/assets/bulk', { symbols: [...selected], enabled }).then((r) => { setSelected(new Set()); return after(r); }), (r) => r.data.message);
  const toggleAsset = (a) => run(a.symbol, () => api.put(`/admin/crypto/assets/${a.symbol}`, { enabled: !a.enabled }).then(after), (r) => r.data.message);
  const setSetting = (body, key) => run(key, () => api.put('/admin/crypto/settings', body).then(after), (r) => r.data.message);

  if (d.error && !data) return <ErrorBox message={d.error} onRetry={d.reload} />;
  if (!data) return <Loading />;
  const s = data.settings;
  const enabledCount = data.assets.filter((a) => a.enabled).length;
  const noAddress = data.assets.filter((a) => a.enabled && !a.depositAddress).length;

  return (
    <div className="space-y-4">
      <Card title="Crypto Deposit System" actions={<Button variant={s.enabled ? 'danger' : 'success'} busy={busy === 'master'} disabled={!!busy} onClick={() => setSetting({ enabled: !s.enabled }, 'master')}><Power size={13} />{s.enabled ? 'Turn off' : 'Turn on'}</Button>}>
        <p className={`text-xs ${s.enabled ? 'text-emerald-400' : 'text-amber-400'}`}>
          {s.enabled ? `On: users can deposit the ${enabledCount} enabled coin${enabledCount === 1 ? '' : 's'}. Approved deposits go to each coin's wallet, not the fiat balance.` : 'Off: users cannot make crypto deposits. Their coin wallets and conversion are not affected.'}
        </p>
        {noAddress > 0 && <p className="text-[11px] text-amber-400 mt-1">{noAddress} enabled coin{noAddress === 1 ? ' has' : 's have'} no deposit address yet.</p>}
        <div className="grid sm:grid-cols-3 gap-3 mt-3">
          <div className="flex items-center justify-between rounded-xl bg-[#22282E] border border-[#2F3944] px-3 py-2">
            <div><p className="text-xs text-white flex items-center gap-1.5"><ArrowLeftRight size={12} />Convert</p><p className="text-[10px] text-[#6B7280]">Fiat ⇄ crypto at live prices</p></div>
            <Toggle checked={s.convertEnabled} disabled={busy === 'convert'} onChange={(v) => setSetting({ convertEnabled: v }, 'convert')} />
          </div>
          <div className="flex items-end gap-2 rounded-xl bg-[#22282E] border border-[#2F3944] px-3 py-2 sm:col-span-2">
            <Field label="Conversion fee (%)" className="flex-1"><input type="number" step="0.01" min="0" max="10" className={inputCls} value={fee ?? s.convertFeePercent} onChange={(e) => setFee(e.target.value)} /></Field>
            <Button busy={busy === 'fee'} disabled={fee === null || !!busy} onClick={() => setSetting({ convertFeePercent: fee }, 'fee').then(() => setFee(null))}>Save</Button>
          </div>
        </div>
      </Card>

      <Card title={`Cryptocurrencies (${data.assets.length})`}
        actions={<div className="flex flex-wrap items-center gap-2">
          {selected.size > 0 && <>
            <span className="text-[11px] text-[#8C96A8]">{selected.size} selected</span>
            <Button size="sm" variant="success" busy={busy === 'bulk-true'} disabled={!!busy} onClick={() => bulk(true)}>Enable</Button>
            <Button size="sm" variant="secondary" busy={busy === 'bulk-false'} disabled={!!busy} onClick={() => bulk(false)}>Disable</Button>
          </>}
          <SearchBox value={q} onChange={setQ} placeholder="Search coin…" />
        </div>}>
        <Tabs value={filter} onChange={setFilter} tabs={[{ value: 'all', label: 'All' }, { value: 'on', label: `Enabled (${enabledCount})` }, { value: 'off', label: 'Disabled' }, { value: 'noaddr', label: 'Missing address' }]} />
        <div className="overflow-x-auto mt-2">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-[10px] uppercase tracking-wide text-[#6B7280] border-b border-[#2F3944]">
                <th className="py-2 pr-2 text-left w-8"><input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Select all" /></th>
                <th className="py-2 text-left">Coin</th>
                <th className="py-2 text-right">Live price</th>
                <th className="py-2 text-right hidden md:table-cell">24h</th>
                <th className="py-2 pl-4 text-left">Deposit address</th>
                <th className="py-2 text-right hidden lg:table-cell">Holders</th>
                <th className="py-2 text-right">Enabled</th>
                <th className="py-2 w-16" />
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.symbol} className="border-b border-[#2F3944]/60 hover:bg-white/[.02]">
                  <td className="py-2 pr-2"><input type="checkbox" checked={selected.has(a.symbol)} onChange={() => toggleOne(a.symbol)} aria-label={`Select ${a.symbol}`} /></td>
                  <td className="py-2"><div className="flex items-center gap-2.5"><CoinIcon symbol={a.symbol} icon={a.icon} /><div><p className="text-white font-medium">{a.name}</p><p className="text-[10px] text-[#6B7280]">{a.symbol}{a.network ? ` · ${a.network}` : ''}</p></div></div></td>
                  <td className="py-2 text-right text-white tabular-nums">{usd(a.priceUsd)}</td>
                  <td className={`py-2 text-right tabular-nums hidden md:table-cell ${a.change24h >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{a.change24h == null ? '—' : `${a.change24h >= 0 ? '+' : ''}${a.change24h.toFixed(2)}%`}</td>
                  <td className="py-2 pl-4 max-w-[220px]">{a.depositAddress ? <span className="font-mono text-[11px] text-[#A5AFC4] truncate block" title={a.depositAddress}>{a.depositAddress}</span> : <span className="text-[11px] text-[#6B7280]">Not set</span>}</td>
                  <td className="py-2 text-right text-[#A5AFC4] hidden lg:table-cell">{a.holders || '—'}</td>
                  <td className="py-2 text-right"><div className="inline-flex"><Toggle checked={a.enabled} disabled={busy === a.symbol} onChange={() => toggleAsset(a)} /></div></td>
                  <td className="py-2 text-right"><Button size="sm" variant="secondary" onClick={() => setEdit(a)}><Pencil size={12} />Edit</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <Empty icon={Bitcoin} title="No coins match" />}
        </div>
      </Card>
      {edit && <AssetEditor asset={edit} onClose={() => setEdit(null)} onSaved={d.reload} />}
    </div>
  );
}

/* ============================== Crypto deposits review ============================== */

const TONE = { pending: 'amber', approved: 'green', rejected: 'red' };

function DepositDetail({ d, onClose, onDone }) {
  const api = useApi();
  const { busy, run } = useAction();
  const [amount, setAmount] = useState(String(d.amount));
  const [note, setNote] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const decide = (decision, body) => run(decision, () => api.patch(`/admin/crypto/deposits/${d._id}/${decision}`, body).then((r) => { onDone(); onClose(); return r; }), (r) => r.data.message);
  return (
    <Modal open wide title={`${d.symbol} deposit · ${d.reference}`} onClose={() => !busy && onClose()}>
      <div className="grid md:grid-cols-2 gap-4 text-[11px]">
        <div className="space-y-2">
          <div className="rounded-2xl border border-[#2F3944] p-3 space-y-1">
            <p className="text-white text-sm font-semibold">{d.amount} {d.symbol}</p>
            <p className="text-[#8C96A8]">≈ {money(d.amount * (d.priceAtSubmit || 0), d.currency)} when submitted</p>
            <p className="text-[#8C96A8]">Network {d.network || '—'}</p>
            <p className="text-[#8C96A8] break-all">To <span className="font-mono">{d.address}</span>{d.memo ? ` · memo ${d.memo}` : ''}</p>
            {d.txHash && <p className="text-white break-all flex items-start gap-1.5">TXID <span className="font-mono">{d.txHash}</span><button type="button" onClick={() => navigator.clipboard?.writeText(d.txHash)} className="text-[#8C96A8] hover:text-white"><CopyIcon size={11} /></button></p>}
            <p className="text-[#6B7280]">Submitted {date(d.createdAt)}</p>
          </div>
          <div className="rounded-2xl border border-[#2F3944] p-3 space-y-1">
            <p className="text-white font-semibold text-xs">User</p>
            <p className="text-white">{who(d.user)}</p>
            <p className="text-[#8C96A8] break-all">{d.user?.email}</p>
          </div>
          <p className="text-[#8C96A8]">Check the transaction on a block explorer for {d.network || d.symbol} before approving.</p>
        </div>
        <div className="space-y-3">
          {d.proof ? (
            <a href={fileUrl(d.proof)} target="_blank" rel="noreferrer" className="block">
              <img src={fileUrl(d.proof)} alt="Proof" className="w-full max-h-64 object-contain rounded-xl bg-black/30" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
              <span className="text-blue-400 inline-flex items-center gap-1 mt-1">Open proof <ExternalLink size={11} /></span>
            </a>
          ) : <p className="text-[#6B7280]">No screenshot attached.</p>}
          {d.status === 'pending' ? (
            !rejecting ? (
              <>
                <Field label={`Amount to credit (${d.symbol})`} hint="Change it if the amount received differs."><input type="number" step="any" className={inputCls} value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
                <div className="flex gap-2">
                  <Button variant="success" busy={busy === 'approve'} disabled={!!busy || !(Number(amount) > 0)} onClick={() => decide('approve', { amount })}><Check size={13} />Approve and credit {amount} {d.symbol}</Button>
                  <Button variant="danger" disabled={!!busy} onClick={() => setRejecting(true)}><X size={13} />Reject</Button>
                </div>
              </>
            ) : (
              <>
                <Field label="Reason (the user sees this)"><textarea className={`${inputCls} h-20 py-2`} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
                <div className="flex gap-2">
                  <Button variant="secondary" disabled={busy === 'reject'} onClick={() => setRejecting(false)}>Back</Button>
                  <Button variant="danger" busy={busy === 'reject'} disabled={!note.trim()} onClick={() => decide('reject', { note })}>Reject deposit</Button>
                </div>
              </>
            )
          ) : (
            <p className={d.status === 'approved' ? 'text-emerald-400' : 'text-red-400'}>{d.status === 'approved' ? `Approved: ${d.creditedAmount} ${d.symbol} credited` : `Rejected${d.note ? `: ${d.note}` : ''}`} · {date(d.reviewedAt)}</p>
          )}
        </div>
      </div>
    </Modal>
  );
}

/** Transactions → Crypto Deposits */
export function CryptoDeposits() {
  const api = useApi();
  const [status, setStatus] = useState('pending');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null);
  const d = useLoad(() => api.get('/admin/crypto/deposits', { params: { status: status || undefined, search: search || undefined, page, limit: 25 } }).then((r) => r.data.data), [status, search, page]);
  const counts = d.data?.counts || {};
  return (
    <Page title="Crypto Deposits" subtitle="Deposits users made to your crypto addresses. Approving credits the coin to the user's wallet for that coin." icon={Bitcoin}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs value={status} onChange={(v) => { setStatus(v); setPage(1); }} tabs={[
          { value: 'pending', label: `To review${counts.pending ? ` (${counts.pending})` : ''}` },
          { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }, { value: '', label: 'All' }
        ]} />
        <SearchBox value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search user, coin, TXID…" />
      </div>
      {d.error && <ErrorBox message={d.error} onRetry={d.reload} />}
      {d.loading && !d.data ? <Loading /> : (
        <Card>
          <Table rows={d.data?.items || []} onRowClick={setOpen} empty={<Empty icon={Receipt} title={status === 'pending' ? 'No crypto deposits to review' : 'Nothing here'} />} columns={[
            { key: 'user', label: 'User', render: (r) => <div><p className="text-white">{who(r.user)}</p><p className="text-[10px] text-[#6B7280]">{r.user?.email}</p></div> },
            { key: 'coin', label: 'Deposit', render: (r) => <div><p className="text-white font-medium">{r.amount} {r.symbol}</p><p className="text-[10px] text-[#6B7280]">{r.network}</p></div> },
            { key: 'value', label: 'Value then', align: 'right', render: (r) => money(r.amount * (r.priceAtSubmit || 0), r.currency) },
            { key: 'tx', label: 'TXID', render: (r) => <span className="font-mono text-[10px] text-[#A5AFC4]">{r.txHash ? `${r.txHash.slice(0, 10)}…${r.txHash.slice(-6)}` : (r.proof ? 'Screenshot' : '—')}</span> },
            { key: 'status', label: 'Status', render: (r) => <Badge tone={TONE[r.status]}>{r.status}</Badge> },
            { key: 'date', label: 'Submitted', render: (r) => date(r.createdAt) },
            { key: 'act', label: '', render: (r) => <Button size="sm" variant={r.status === 'pending' ? 'primary' : 'secondary'} onClick={(e) => { e.stopPropagation(); setOpen(r); }}>{r.status === 'pending' ? 'Review' : 'View'}</Button> }
          ]} />
        </Card>
      )}
      {d.data && <Pager page={page} total={d.data.total} limit={d.data.limit} onPage={setPage} />}
      {open && <DepositDetail d={open} onClose={() => setOpen(null)} onDone={d.reload} />}
    </Page>
  );
}


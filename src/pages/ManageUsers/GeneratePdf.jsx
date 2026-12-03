// Manage Users → a user → "Generate PDF": paste a message, get a branded PDF for that user.
// Made in the browser (jsPDF), so nothing is stored on the server.
//
// Design: a thin accent bar, the site logo and name, the date, who it is for, the title and the
// message. Every page carries a faint logo watermark and a footer with page numbers.
// The logo is the one uploaded in Site Settings (PNG, JPG, WebP, GIF, SVG or ICO); without one,
// the bundled mark is used. The accent colour is taken from the logo.
import { useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import { FileDown, Eye } from 'lucide-react';
import { Button, Field, inputCls } from '../../products/kit';
import { API_BASE_URL, STATIC_BASE_URL } from '../../api/config';
import { toast } from '../../lib/toast';
import bundledLogo from '../../assets/logo.svg';

const today = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/* ------------------------------ branding ------------------------------ */

/** Loads any image (also SVG and ICO) without tainting the canvas: fetched as a blob first. */
async function loadImage(url) {
  const blob = await (await fetch(url)).blob();
  const src = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(src), 0);
  }
}

const sizeOf = (img) => ({ w: img.naturalWidth || 512, h: img.naturalHeight || 512 });

/** The logo drawn sharp at `height` px (crisp in print), as a PNG data URL. */
function rasterize(img, height) {
  const { w, h } = sizeOf(img);
  const c = document.createElement('canvas');
  c.height = height; c.width = Math.max(1, Math.round((w / h) * height));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return { data: c.toDataURL('image/png'), w: c.width, h: c.height, canvas: c };
}

/** The logo's main colour (its most saturated pixels), for the accent bar and title rule. */
function accentOf(canvas) {
  try {
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    let r = 0; let g = 0; let b = 0; let n = 0;
    for (let i = 0; i < data.length; i += 16) {
      const [R, G, B, A] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
      if (A < 200) continue;
      const max = Math.max(R, G, B); const min = Math.min(R, G, B);
      if (max - min < 60 || max < 60) continue; // skip greys, white and black
      r += R; g += G; b += B; n += 1;
    }
    if (n > 20) return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
  } catch { /* fall through */ }
  return null;
}

/** A faint, tilted logo (and site name) baked into a PNG with transparency. */
function watermarkOf(img, name) {
  const S = 1400;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  ctx.globalAlpha = 0.08;
  ctx.translate(S / 2, S / 2);
  ctx.rotate(-Math.PI / 7);
  const { w, h } = sizeOf(img);
  const lh = name ? 380 : 520;
  const lw = Math.min(S * 0.8, (w / h) * lh);
  const drawH = (h / w) * lw;
  ctx.drawImage(img, -lw / 2, -drawH / 2 - (name ? 90 : 0), lw, drawH);
  if (name) {
    ctx.fillStyle = '#111827';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    let size = 120;
    ctx.font = `700 ${size}px Helvetica, Arial, sans-serif`;
    while (ctx.measureText(name).width > S * 0.85 && size > 40) { size -= 6; ctx.font = `700 ${size}px Helvetica, Arial, sans-serif`; }
    ctx.fillText(name, 0, drawH / 2 - 40);
  }
  return c.toDataURL('image/png');
}

/** Site name, logo, accent colour and watermark, loaded once per tab. */
function useBrand() {
  const [brand, setBrand] = useState({ ready: false, name: '', logo: null, watermark: null, accent: [232, 116, 42] });
  useEffect(() => {
    let alive = true;
    (async () => {
      let name = ''; let img = null;
      try {
        const s = (await (await fetch(`${API_BASE_URL}/public/settings`)).json())?.settings || {};
        name = (s.websiteName || '').trim();
        if (s.logo) img = await loadImage(/^https?:/.test(s.logo) ? s.logo : `${STATIC_BASE_URL}${s.logo}`).catch(() => null);
      } catch { /* bundled logo below */ }
      if (!img) img = await loadImage(bundledLogo).catch(() => null);
      const logo = img ? rasterize(img, 240) : null;
      const accent = (logo && accentOf(logo.canvas)) || [232, 116, 42];
      // A wide logo already spells the name (a wordmark), so the name isn't printed beside it again.
      const wordmark = !!logo && logo.w / logo.h > 2.2;
      if (alive) setBrand({ ready: true, name, wordmark, logo: logo && { data: logo.data, w: logo.w, h: logo.h }, watermark: img ? watermarkOf(img, wordmark ? '' : name) : null, accent });
    })();
    return () => { alive = false; };
  }, []);
  return brand;
}

/* ------------------------------ the PDF ------------------------------ */

// jsPDF's built-in fonts cover Western European text (incl. € ’ “ ” — • …). Other symbols are
// written out so nothing prints as garbage.
const SWAP = { '₦': 'NGN ', '₵': 'GHS ', '₹': 'INR ', '₱': 'PHP ', '₿': 'BTC ', '✓': '-', '✔': '-', '→': '->', '←': '<-', '≈': '~', ' ': ' ' };
const PRINTABLE = /[\t\n\r\x20-\x7e\xa0-\xff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/;
const clean = (t) => Array.from(String(t || '')).map((ch) => (PRINTABLE.test(ch) ? ch : SWAP[ch] ?? '')).join('');

const INK = [17, 24, 39];       // headings
const BODY = [55, 65, 81];      // text
const MUTED = [107, 114, 128];  // labels
const LINE = [229, 231, 235];   // hairlines

function buildPdf({ brand, user, title, message, date }) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 56;
  const BOTTOM = H - 76;      // text stops above the footer
  const accent = brand.accent;

  const decorate = () => {
    if (brand.watermark) { const s = 420; doc.addImage(brand.watermark, 'PNG', (W - s) / 2, (H - s) / 2 + 10, s, s, 'wm', 'FAST'); }
    doc.setFillColor(...accent); doc.rect(0, 0, W, 4, 'F');
  };
  const label = (text, x, y, align) => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(...MUTED);
    doc.setCharSpace(0.8); doc.text(text.toUpperCase(), x, y, align ? { align } : undefined); doc.setCharSpace(0);
  };

  decorate();
  let y = M;

  // Header: logo + site name on the left, date on the right.
  let x = M;
  if (brand.logo) {
    const h = brand.wordmark ? 32 : 30; const w = Math.min(brand.wordmark ? 190 : 160, (brand.logo.w / brand.logo.h) * h);
    doc.addImage(brand.logo.data, 'PNG', x, y - 4, w, (brand.logo.h / brand.logo.w) * w, 'logo', 'FAST');
    x += w + 10;
  }
  if (brand.name && !brand.wordmark) { doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.setTextColor(...INK); doc.text(clean(brand.name), x, y + 15); }
  label('Date', W - M, y + 4, 'right');
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...INK); doc.text(clean(date), W - M, y + 19, { align: 'right' });
  y += 44;
  doc.setDrawColor(...LINE); doc.setLineWidth(0.75); doc.line(M, y, W - M, y);
  y += 30;

  // Who it is for (left) and the account ID (right).
  const name = user.fullName && user.fullName !== 'Not set' ? user.fullName : [user.firstName, user.lastName].filter(Boolean).join(' ');
  label('Prepared for', M, y);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(...INK); doc.text(clean(name || user.email), M, y + 17);
  if (name && user.email) { doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...MUTED); doc.text(clean(user.email), M, y + 32); }
  if (user.accountId) {
    const cx = W / 2 + 40;
    label('Account ID', cx, y);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...INK);
    doc.text(doc.splitTextToSize(clean(user.accountId), W - M - cx)[0], cx, y + 17);
  }
  y += 78;

  // Title with a short accent rule under it.
  if (title.trim()) {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.setTextColor(...INK);
    for (const l of doc.splitTextToSize(clean(title.trim()), W - 2 * M)) { doc.text(l, M, y); y += 25; }
    doc.setFillColor(...accent); doc.rect(M, y - 13, 36, 2.5, 'F');
    y += 14;
  }

  // Message. "# " / "## " lines become headings and "- " / "• " lines bullets; blank lines split paragraphs.
  const newPageIfNeeded = (need) => { if (y + need > BOTTOM) { doc.addPage(); decorate(); y = M + 6; } };
  const width = W - 2 * M;
  const lines = clean(message).replace(/\r\n/g, '\n').split('\n');
  let gap = false;
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '');
    if (!line.trim()) { gap = true; continue; }
    if (gap) { y += 8; gap = false; }
    const head = line.match(/^(#{1,3})\s+(.*)$/);
    const bullet = line.match(/^\s*(?:[-*•])\s+(.*)$/);
    if (head) {
      const size = head[1].length === 1 ? 14 : 12;
      y += 6; newPageIfNeeded(size + 18);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(size); doc.setTextColor(...INK);
      for (const l of doc.splitTextToSize(head[2], width)) { newPageIfNeeded(size + 6); doc.text(l, M, y); y += size + 6; }
      y += 2;
      continue;
    }
    doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(...BODY);
    if (bullet) {
      const wrapped = doc.splitTextToSize(bullet[1], width - 16);
      wrapped.forEach((l, i) => {
        newPageIfNeeded(17);
        if (i === 0) { doc.setFillColor(...accent); doc.circle(M + 3, y - 3.5, 1.8, 'F'); }
        doc.text(l, M + 16, y); y += 17;
      });
      continue;
    }
    for (const l of doc.splitTextToSize(line, width)) { newPageIfNeeded(17); doc.text(l, M, y); y += 17; }
  }

  // Footer on every page: site name on the left, page number on the right.
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(...LINE); doc.setLineWidth(0.75); doc.line(M, H - 50, W - M, H - 50);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...MUTED);
    if (brand.name) doc.text(clean(brand.name), M, H - 34);
    doc.text(`Page ${i} of ${pages}`, W - M, H - 34, { align: 'right' });
  }
  doc.setProperties({ title: clean(title.trim() || 'Document'), author: clean(brand.name || ''), subject: clean(name || user.email || ''), creator: clean(brand.name || '') });
  return doc;
}

export default function GeneratePdfTab({ user }) {
  const brand = useBrand();
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [date, setDate] = useState(today());
  const fileName = () => {
    const who = (user.fullName && user.fullName !== 'Not set' ? user.fullName : user.email || 'user').replace(/[^\w.-]+/g, '-');
    const what = (title.trim() || 'document').replace(/[^\w.-]+/g, '-').slice(0, 40);
    return `${who}-${what}-${new Date().toISOString().slice(0, 10)}.pdf`;
  };
  const make = () => buildPdf({ brand, user, title, message, date });
  const preview = () => {
    try { window.open(make().output('bloburl'), '_blank', 'noopener'); } catch (e) { toast.error(`Could not create the PDF: ${e.message}`); }
  };
  const download = () => {
    try { make().save(fileName()); toast.success('PDF downloaded'); } catch (e) { toast.error(`Could not create the PDF: ${e.message}`); }
  };
  const disabled = !message.trim() || !brand.ready;
  return (
    <div className="space-y-3">
      <p className="text-xs text-[#8C96A8]">Paste the message for {user.firstName || user.email}. The PDF uses your site logo (as a header and a faint watermark on every page), the date, and this user’s name, email and account ID. Start a line with <code className="text-[#C9D1DD]"># </code> for a heading or <code className="text-[#C9D1DD]">- </code> for a bullet point.</p>
      <Field label="Title"><input className={inputCls} maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Account statement, Notice of approval" /></Field>
      <Field label="Message"><textarea className={`${inputCls} h-auto py-2 min-h-[220px]`} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Paste or type the text that goes in the PDF. Line breaks are kept." /></Field>
      <Field label="Date shown on the PDF"><input className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={disabled} onClick={preview}><Eye size={13} />Preview</Button>
        <Button disabled={disabled} onClick={download}><FileDown size={13} />{brand.ready ? 'Download PDF' : 'Loading logo…'}</Button>
      </div>
    </div>
  );
}

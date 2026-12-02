// Manage Users → a user → "Generate PDF": paste a message, get a branded PDF for that user.
// Made in the browser (jsPDF), so nothing is stored on the server.
import { useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import { FileDown, Eye } from 'lucide-react';
import { Button, Field, inputCls } from '../../products/kit';
import { API_BASE_URL, STATIC_BASE_URL } from '../../api/config';
import { toast } from '../../lib/toast';

const today = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/** Site name and logo (as a data URL jsPDF can embed; SVG/ICO logos fall back to the name). */
function useBrand() {
  const [brand, setBrand] = useState({ name: '', logo: null });
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const s = (await (await fetch(`${API_BASE_URL}/public/settings`)).json())?.settings || {};
        let logo = null;
        if (s.logo && /\.(png|jpe?g|webp|gif)$/i.test(s.logo)) {
          const url = /^https?:/.test(s.logo) ? s.logo : `${STATIC_BASE_URL}${s.logo}`;
          const blob = await (await fetch(url)).blob();
          const img = await createImageBitmap(blob);
          const c = document.createElement('canvas');
          const scale = Math.min(1, 240 / img.width, 80 / img.height);
          c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          logo = { data: c.toDataURL('image/png'), w: c.width, h: c.height };
        }
        if (alive) setBrand({ name: s.websiteName || '', logo });
      } catch { /* name only */ }
    })();
    return () => { alive = false; };
  }, []);
  return brand;
}

function buildPdf({ brand, user, title, message, date }) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 56;
  let y = M;

  // Header: logo and/or site name, date on the right.
  if (brand.logo) {
    const h = 28; const w = (brand.logo.w / brand.logo.h) * h;
    doc.addImage(brand.logo.data, 'PNG', M, y - 6, w, h);
    if (brand.name) { doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text(brand.name, M + w + 10, y + 13); }
  } else if (brand.name) {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(17); doc.text(brand.name, M, y + 12);
  }
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(110);
  doc.text(date, W - M, y + 12, { align: 'right' });
  y += 34;
  doc.setDrawColor(225); doc.setLineWidth(1); doc.line(M, y, W - M, y);
  y += 26;

  // Recipient.
  const name = user.fullName && user.fullName !== 'Not set' ? user.fullName : [user.firstName, user.lastName].filter(Boolean).join(' ');
  doc.setTextColor(110); doc.setFontSize(9); doc.text('PREPARED FOR', M, y);
  y += 15;
  doc.setTextColor(20); doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text(name || user.email, M, y);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(80);
  const lines = [user.email, user.accountId ? `Account ID: ${user.accountId}` : ''].filter(Boolean);
  lines.forEach((l) => { y += 14; doc.text(l, M, y); });
  y += 30;

  // Title and message.
  if (title.trim()) {
    doc.setTextColor(20); doc.setFont('helvetica', 'bold'); doc.setFontSize(15);
    doc.splitTextToSize(title.trim(), W - 2 * M).forEach((l) => { doc.text(l, M, y); y += 20; });
    y += 6;
  }
  doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(40);
  const lineH = 16;
  for (const para of message.replace(/\r\n/g, '\n').split('\n')) {
    const wrapped = para.trim() ? doc.splitTextToSize(para, W - 2 * M) : [''];
    for (const l of wrapped) {
      if (y > H - M - 30) { doc.addPage(); y = M; }
      doc.text(l, M, y);
      y += lineH;
    }
  }

  // Footer on every page.
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(235); doc.line(M, H - M + 8, W - M, H - M + 8);
    doc.setFontSize(8.5); doc.setTextColor(130);
    if (brand.name) doc.text(brand.name, M, H - M + 24);
    doc.text(`Page ${i} of ${pages}`, W - M, H - M + 24, { align: 'right' });
  }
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
  return (
    <div className="space-y-3">
      <p className="text-xs text-[#8C96A8]">Paste the message for {user.firstName || user.email}. The PDF uses your site name and logo, the date, and this user’s name, email and account ID.</p>
      <Field label="Title"><input className={inputCls} maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Account statement, Notice of approval" /></Field>
      <Field label="Message"><textarea className={`${inputCls} h-auto py-2 min-h-[220px]`} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Paste or type the text that goes in the PDF. Line breaks are kept." /></Field>
      <Field label="Date shown on the PDF"><input className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={!message.trim()} onClick={preview}><Eye size={13} />Preview</Button>
        <Button disabled={!message.trim()} onClick={download}><FileDown size={13} />Download PDF</Button>
      </div>
    </div>
  );
}

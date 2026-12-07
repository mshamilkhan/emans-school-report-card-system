// Loaded only when a teacher downloads — keeps the app itself small and fast.
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import ReportCard from './components/ReportCard.jsx';

const BASE = import.meta.env.BASE_URL;

function saveBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}

export const fileName = (m, ext) =>
  `${m.student.name} - Class ${m.student.cls} - ${m.termLabel} ${m.session}.${ext}`.replace(/[\\/:*?"<>|]+/g, '-');

/* ===================== PDF ===================== */
async function renderToCanvas(model, host) {
  const div = document.createElement('div');
  host.appendChild(div);
  const root = createRoot(div);
  flushSync(() => root.render(createElement(ReportCard, { m: model })));
  await Promise.all([...div.querySelectorAll('img')].map((img) => (img.complete ? null : img.decode().catch(() => null))));
  if (document.fonts) await document.fonts.ready;
  const canvas = await html2canvas(div.firstChild, { scale: 2.5, backgroundColor: '#ffffff', useCORS: true, logging: false });
  root.unmount();
  div.remove();
  return canvas;
}

/** models: one or many report cards → one PDF (one A4 page each). */
export async function downloadPdf(models, name, onProgress) {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;pointer-events:none;';
  document.body.appendChild(host);
  try {
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    for (let i = 0; i < models.length; i++) {
      onProgress && onProgress(i, models.length);
      const canvas = await renderToCanvas(models[i], host);
      if (i) pdf.addPage();
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
      await new Promise((r) => setTimeout(r, 0)); // keep the page responsive
    }
    pdf.setProperties({ title: name.replace(/\.pdf$/, ''), author: models[0].school });
    saveBlob(pdf.output('blob'), name);
  } finally { host.remove(); }
}

/* ===================== Word (.docx, editable) ===================== */
let imgCache;
async function images() {
  if (!imgCache) {
    const get = (f) => fetch(BASE + 'assets/' + f).then((r) => r.arrayBuffer());
    const [crest, word] = await Promise.all([get('crest.png'), get('wordmark.png')]);
    imgCache = { crest, word };
  }
  return imgCache;
}

export async function downloadDocx(models, name) {
  const d = await import('docx');
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, BorderStyle,
    ShadingType, ImageRun, VerticalAlign, TableLayoutType } = d;
  const img = await images();
  const NAVY = '211E5E', RED = 'A01D22', GREEN = '2E9E44', MUTED = '6B6A85', SOFT = 'F5F5FA', LINE = 'E3E2EE';
  const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const noBorders = { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none };
  const thin = { style: BorderStyle.SINGLE, size: 4, color: LINE };

  const t = (text, o = {}) => new TextRun({ text: String(text), font: 'Calibri', size: o.size || 20, bold: o.bold, color: o.color || '1D1B3A', allCaps: o.caps, characterSpacing: o.spacing });
  const p = (runs, o = {}) => new Paragraph({ children: Array.isArray(runs) ? runs : [runs], alignment: o.align, spacing: { before: o.before || 0, after: o.after || 0 } });
  const cell = (children, o = {}) => new TableCell({
    children: Array.isArray(children) ? children : [children],
    width: o.w ? { size: o.w, type: WidthType.PERCENTAGE } : undefined,
    shading: o.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: o.fill } : undefined,
    verticalAlign: VerticalAlign.CENTER, columnSpan: o.span,
    margins: { top: o.pad ?? 70, bottom: o.pad ?? 70, left: 100, right: 100 },
    borders: o.borders,
  });
  const heading = (text) => p([t(text, { bold: true, color: NAVY, size: 20, caps: true, spacing: 20 })], { before: 200, after: 80 });

  function card(m) {
    const two = m.sem === '2';
    const out = [];
    // Header: crest | wordmark + contact | title
    out.push(new Table({
      width: { size: 100, type: WidthType.PERCENTAGE }, borders: noBorders, layout: TableLayoutType.FIXED,
      rows: [new TableRow({ children: [
        cell(p(new ImageRun({ type: 'png', data: img.crest, transformation: { width: 62, height: 68 } })), { w: 13, borders: noBorders }),
        cell([
          p(new ImageRun({ type: 'png', data: img.word, transformation: { width: 150, height: 52 } })),
          p(t([m.campus, m.address, m.phone && 'Ph: ' + m.phone].filter(Boolean).join('  ·  '), { size: 16, color: MUTED }), { before: 40 }),
        ], { w: 52, borders: noBorders }),
        cell([
          p(t('PROGRESS REPORT', { bold: true, color: NAVY, size: 24, spacing: 30 }), { align: AlignmentType.RIGHT }),
          p(t(m.termLabel, { bold: true, color: RED, size: 26 }), { align: AlignmentType.RIGHT, before: 40 }),
          p(t('Session ' + m.session, { color: MUTED, size: 18 }), { align: AlignmentType.RIGHT }),
        ], { w: 35, borders: noBorders }),
      ] })],
    }));
    out.push(new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 18, color: NAVY, space: 1 } }, spacing: { after: 160 }, children: [] }));

    // Student info
    const info = [['Student Name', m.student.name], ["Father's Name", m.student.father || '–'], ['Class', m.student.cls],
      ['Roll No', m.student.roll || '–'], ['Attendance', m.attendance], ['Date of Birth', m.student.dob || '–']];
    const infoCell = (pair) => cell([p(t(pair[0], { size: 15, color: MUTED, bold: true, caps: true })), p(t(pair[1], { size: 21, bold: true }))], { fill: SOFT, borders: noBorders, w: 33 });
    out.push(new Table({
      width: { size: 100, type: WidthType.PERCENTAGE }, borders: noBorders, layout: TableLayoutType.FIXED,
      rows: [new TableRow({ children: info.slice(0, 3).map(infoCell) }), new TableRow({ children: info.slice(3).map(infoCell) })],
    }));
    out.push(p([], { after: 160 }));

    // Marks table
    const head = two
      ? ['Subject', 'Max', '1st Sem', '2nd Sem', 'Grade', 'Annual', 'Annual %', 'Grade']
      : ['Subject', 'Max Marks', 'Obtained', 'Percentage', 'Grade'];
    const widths = two ? [22, 8, 10, 10, 9, 15, 14, 12] : [34, 15, 15, 20, 16];
    const borders = { top: thin, bottom: thin, left: none, right: none };
    const hdr = new TableRow({ tableHeader: true, children: head.map((h, i) => cell(p(t(h, { bold: true, color: 'FFFFFF', size: 18 }), { align: i ? AlignmentType.CENTER : AlignmentType.LEFT }), { fill: i >= 5 ? '2F2B7A' : NAVY, w: widths[i], borders })) });
    const body = m.rows.map((r, k) => {
      const vals = two
        ? [r.subject, r.max, r.s1, r.s2, r.grade, r.ann === '–' ? '–' : `${r.ann} / ${r.annMax}`, r.annPct, r.annGrade]
        : [r.subject, r.max, r.obt, r.pct, r.grade];
      return new TableRow({ children: vals.map((v, i) => cell(p(t(v, {
        bold: i === 0 || (two ? i === 3 || i === 7 : i === 2 || i === 4),
        color: (two ? (i === 3 && r.low) || (i === 6 && r.annLow) : (i === 2 || i === 3) && r.low) ? RED : undefined, size: 19,
      }), { align: i ? AlignmentType.CENTER : AlignmentType.LEFT }), { fill: two && i >= 5 ? 'F1F0FA' : k % 2 ? 'FAFAFD' : undefined, w: widths[i], borders })) });
    });
    const totVals = two
      ? ['Total', m.summary.total, m.sem1Obt, m.summary.obt, m.summary.grade, `${m.annual.obt} / ${m.annual.total}`, m.annual.pct, m.annual.grade]
      : ['Total', m.summary.total, m.summary.obt, m.summary.pct, m.summary.grade];
    const tot = new TableRow({ children: totVals.map((v, i) => cell(p(t(v, { bold: true, size: 19 }), { align: i ? AlignmentType.CENTER : AlignmentType.LEFT }), { fill: 'ECEBF6', w: widths[i], borders })) });
    out.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, layout: TableLayoutType.FIXED, borders: noBorders, rows: [hdr, ...body, tot] }));
    out.push(p([], { after: 140 }));

    // Result tiles
    const tiles = (title, s, strong) => new TableRow({ children: [
      cell(p(t(title, { bold: true, color: NAVY, size: 17, caps: true })), { w: 20, borders: noBorders }),
      ...[['Marks', s.obt, 'out of ' + s.total], ['Percentage', s.pct, ''], ['Grade', s.grade, s.remark], ['Position', s.pos, s.of ? 'out of ' + s.of : '']]
        .map(([label, val, sub], i) => cell([
          p(t(label, { size: 14, bold: true, caps: true, color: strong ? 'D6D5EA' : MUTED }), { align: AlignmentType.CENTER }),
          p(t(val, { size: 32, bold: true, color: strong ? 'FFFFFF' : NAVY }), { align: AlignmentType.CENTER }),
          p(t(sub || ' ', { size: 15, color: strong ? 'D6D5EA' : MUTED }), { align: AlignmentType.CENTER }),
        ], { w: 20, fill: strong ? (i === 3 ? RED : NAVY) : SOFT, borders: { top: { style: BorderStyle.SINGLE, size: 24, color: 'FFFFFF' }, bottom: { style: BorderStyle.SINGLE, size: 24, color: 'FFFFFF' }, left: { style: BorderStyle.SINGLE, size: 24, color: 'FFFFFF' }, right: { style: BorderStyle.SINGLE, size: 24, color: 'FFFFFF' } } })),
    ] });
    const tileRows = [tiles(two ? '2nd Semester' : 'Result', m.summary, !two)];
    if (two) tileRows.push(tiles('Annual Result (1st + 2nd)', m.annual, true));
    out.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, layout: TableLayoutType.FIXED, borders: noBorders, rows: tileRows }));

    // Traits
    out.push(heading('Personal Development & Activities'));
    const rowsT = [];
    for (let i = 0; i < m.traits.length; i += 4) {
      rowsT.push(new TableRow({ children: [0, 1, 2, 3].map((j) => {
        const tr = m.traits[i + j];
        return cell(p(tr ? [t(tr.on ? '☑  ' : '☐  ', { color: tr.on ? GREEN : 'B9B7CF', size: 22, bold: true }), t(tr.name, { size: 18, bold: tr.on, color: tr.on ? '1D1B3A' : '8A89A3' })] : []), { w: 25, borders: noBorders, pad: 30 });
      }) }));
    }
    if (rowsT.length) out.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, layout: TableLayoutType.FIXED, borders: noBorders, rows: rowsT }));

    // Remarks (editable in Word)
    out.push(heading("Class Teacher's Remarks"));
    out.push(new Table({
      width: { size: 100, type: WidthType.PERCENTAGE }, layout: TableLayoutType.FIXED,
      borders: { ...noBorders, left: { style: BorderStyle.SINGLE, size: 30, color: RED } },
      rows: [new TableRow({ children: [cell(p(t(m.comment || ' ', { size: 20 })), { fill: SOFT, pad: 140, borders: { top: none, bottom: none, right: none, left: { style: BorderStyle.SINGLE, size: 30, color: RED } } })] })],
    }));
    out.push(p([t('Grading:  ', { bold: true, color: NAVY, size: 16 }), ...m.scale.map((g) => t(`${g.grade} ${g.range}%     `, { size: 16, color: MUTED }))], { before: 160 }));

    // Signatures
    const sig = (label, name) => cell([p([], { before: 500 }), new Paragraph({ border: { top: { style: BorderStyle.SINGLE, size: 6, color: 'B9B7CF', space: 4 } }, alignment: AlignmentType.CENTER, children: [t(label, { bold: true, color: MUTED, size: 18 })] }), p(t(name || ' ', { size: 16, color: MUTED }), { align: AlignmentType.CENTER })], { w: 33, borders: noBorders });
    out.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, layout: TableLayoutType.FIXED, borders: noBorders,
      rows: [new TableRow({ children: [sig('Class Teacher', m.classTeacher), sig('Principal', m.principal), sig('Parent / Guardian', '')] })] }));
    out.push(p(t(`${m.school}  ·  Issued ${m.issued}`, { size: 15, color: MUTED }), { align: AlignmentType.CENTER, before: 200 }));
    return out;
  }

  const doc = new Document({
    creator: models[0].school, title: name,
    sections: models.map((m) => ({
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 600, bottom: 500, left: 700, right: 700 } } },
      children: card(m),
    })),
  });
  saveBlob(await Packer.toBlob(doc), name);
}

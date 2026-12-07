import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import ReportCard from './ReportCard.jsx';
import { toast } from '../store.js';

export default function Preview({ model, onClose }) {
  const box = useRef(null);
  const [scale, setScale] = useState(0.5);
  const [busy, setBusy] = useState('');

  useLayoutEffect(() => {
    const fit = () => { if (box.current) setScale(Math.min(1, (box.current.clientWidth - 2) / 794)); };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const f = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', f);
    document.body.classList.add('noscroll');
    return () => { document.removeEventListener('keydown', f); document.body.classList.remove('noscroll'); };
  }, [onClose]);

  async function dl(kind) {
    setBusy(kind);
    try {
      const ex = await import('../export.js');
      if (kind === 'pdf') await ex.downloadPdf([model], ex.fileName(model, 'pdf'));
      else await ex.downloadDocx([model], ex.fileName(model, 'docx'));
    } catch (e) { toast('Download failed: ' + e.message, 'error'); }
    finally { setBusy(''); }
  }

  return (
    <div className="modal" role="dialog" aria-label="Report card preview" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-card">
        <div className="modal-bar">
          <b>Report card</b>
          <div className="actions">
            <button className="btn primary" onClick={() => dl('pdf')} disabled={!!busy}>{busy === 'pdf' ? 'Preparing…' : '⬇ PDF'}</button>
            <button className="btn" onClick={() => dl('docx')} disabled={!!busy}>{busy === 'docx' ? 'Preparing…' : '⬇ Word'}</button>
            <button className="btn hide-s" onClick={() => window.print()}>Print</button>
            <button className="icon" onClick={onClose} aria-label="Close">✕</button>
          </div>
        </div>
        <div className="modal-body" ref={box}>
          <div className="rc-scaler" style={{ height: 1123 * scale, width: 794 * scale }}>
            <div className="rc-print" style={{ transform: `scale(${scale})` }}><ReportCard m={model} /></div>
          </div>
        </div>
      </div>
    </div>
  );
}

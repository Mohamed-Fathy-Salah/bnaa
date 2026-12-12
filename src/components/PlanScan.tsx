import { useState } from 'react';
import { getApiKey, ScanError } from '../gemini';
import { scanPlan, type PlanRoom } from '../plan';
import { useStore } from '../store';
import type { Flat } from '../types';
import { uid } from '../utils';
import GeminiKey from './GeminiKey';
import { Modal, NumInput } from './ui';

interface Row extends PlanRoom {
  include: boolean;
}

/** Reads a floor plan with Gemini and adds its rooms to the flat after review. */
export default function PlanScan({ setFlat, onClose }: { setFlat: (fn: (f: Flat) => Flat) => void; onClose: () => void }) {
  const { data, t, label, num } = useStore();
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [hasKey, setHasKey] = useState(() => Boolean(getApiKey()));

  const scan = async () => {
    setBusy(true);
    setError('');
    try {
      const rooms = await scanPlan(files, data.roomCategories.map((c) => ({ id: c.id, name: label(c) })));
      setRows(rooms.map((r) => ({ ...r, include: true })));
    } catch (e) {
      console.error(e);
      const code = e instanceof ScanError ? e.code : 'other';
      setError(t(`plan.error.${code}`, { error: e instanceof Error ? e.message : String(e) }));
    } finally {
      setBusy(false);
    }
  };

  const setRow = (i: number, patch: Partial<Row>) => setRows((rs) => rs && rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const included = rows?.filter((r) => r.include) ?? [];
  const totalFloor = included.reduce((a, r) => a + r.length * r.width, 0);

  const apply = () => {
    setFlat((f) => ({
      ...f,
      rooms: [
        ...f.rooms,
        ...included.map((r) => ({
          id: uid(),
          name: r.name,
          categoryId: r.categoryId || (data.roomCategories[0]?.id ?? ''),
          length: r.length,
          width: r.width,
          height: data.settings.defaultHeight,
        })),
      ],
    }));
    onClose();
  };

  const footer = rows ? (
    <>
      <button className="btn" onClick={() => setRows(null)}>{t('receipt.rescan')}</button>
      <button className="btn primary" onClick={apply} disabled={!included.length}>{t('plan.apply', { n: included.length })}</button>
    </>
  ) : (
    <>
      <button className="btn" onClick={onClose}>{t('common.cancel')}</button>
      <button className="btn primary" onClick={scan} disabled={!hasKey || !files.length || busy}>
        {busy ? t('receipt.reading') : t('plan.read')}
      </button>
    </>
  );

  return (
    <Modal title={t('plan.title')} onClose={onClose} footer={footer}>
      {!rows ? (
        <>
          {!hasKey ? (
            <section className="card">
              <p className="muted" style={{ marginTop: 0 }}>{t('plan.noKey')}</p>
              <GeminiKey onChange={(k) => setHasKey(Boolean(k))} />
            </section>
          ) : (
            <p className="muted">{t('plan.hint')}</p>
          )}
          <label className="field">
            <span className="field-label">{t('plan.files')}</span>
            <input type="file" accept="image/*,application/pdf" multiple disabled={busy} onChange={(e) => setFiles([...(e.target.files ?? [])])} />
          </label>
          {busy && <p className="muted">{t('plan.readingHint')}</p>}
          {error && <p className="error-text" role="alert">{error}</p>}
        </>
      ) : (
        <>
          <p className="muted">{t('plan.review')}</p>
          <div className="table-wrap">
            <table className="table compact stack">
              <thead>
                <tr>
                  <th>{t('common.name')}</th>
                  <th>{t('common.category')}</th>
                  <th>{t('rooms.length')}</th>
                  <th>{t('rooms.width')}</th>
                  <th>{t('rooms.floor')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className={r.include ? '' : 'muted'}>
                    <td>
                      <div className="check-cell">
                        <input type="checkbox" checked={r.include} onChange={(e) => setRow(i, { include: e.target.checked })} aria-label={r.name} />
                        <input value={r.name} onChange={(e) => setRow(i, { name: e.target.value })} aria-label={t('common.name')} />
                      </div>
                    </td>
                    <td data-label={t('common.category')}>
                      <select value={r.categoryId} onChange={(e) => setRow(i, { categoryId: e.target.value })} aria-label={t('common.category')}>
                        {!r.categoryId && <option value="">{t('plan.noCategory')}</option>}
                        {data.roomCategories.map((c) => <option key={c.id} value={c.id}>{label(c)}</option>)}
                      </select>
                    </td>
                    <td data-label={t('rooms.length')}><NumInput className="narrow" value={r.length} onChange={(v) => setRow(i, { length: v ?? 0 })} ariaLabel={t('rooms.length')} /></td>
                    <td data-label={t('rooms.width')}><NumInput className="narrow" value={r.width} onChange={(v) => setRow(i, { width: v ?? 0 })} ariaLabel={t('rooms.width')} /></td>
                    <td data-label={t('rooms.floor')} className="num">{num(r.length * r.width, 2)} {t('unit.m2')}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th colSpan={4}>{t('common.total')}</th>
                  <td>{num(totalFloor, 2)} {t('unit.m2')}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          {included.some((r) => !r.categoryId) && <p className="hint warn-text">{t('plan.uncategorized', { name: label(data.roomCategories[0]) })}</p>}
        </>
      )}
    </Modal>
  );
}

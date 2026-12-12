import { Fragment } from 'react';
import type { ComponentEstimate, FlatEstimate } from '../estimate';
import { useStore } from '../store';
import type { Flat } from '../types';
import { Empty, Stat } from './ui';

export function Schedule({ flat, est }: { flat: Flat; est: FlatEstimate }) {
  const { t, label, numRange } = useStore();
  const span = Math.max(est.days.max, 1);
  const pct = (d: number) => `${(d / span) * 100}%`;
  return (
    <div className="gantt">
      {est.steps.map((s) => {
        const step = flat.steps.find((x) => x.id === s.stepId)!;
        return (
          <div key={s.stepId} className="gantt-row">
            <div className="gantt-label" title={label(step)}>{label(step)}</div>
            <div className="gantt-track">
              <div className="gantt-bar max" style={{ insetInlineStart: pct(s.start.min), width: pct(s.end.max - s.start.min) }} />
              <div className="gantt-bar" style={{ insetInlineStart: pct(s.start.min), width: pct(s.end.min - s.start.min) }} />
            </div>
            <div className="gantt-days small muted">{numRange(s.days)}</div>
          </div>
        );
      })}
      <div className="gantt-axis small muted">
        <span>0</span>
        <span>{numRange(est.days)} {t('common.days')}</span>
      </div>
    </div>
  );
}

/** Rows for the materials a material is made of, indented by depth. Workmanship and time stay with the parent. */
function ComponentRows({ components, depth }: { components: ComponentEstimate[]; depth: number }) {
  const { data, t, label, num, moneyRange } = useStore();
  return (
    <>
      {components.map((c) => {
        const m = data.materials.find((x) => x.id === c.materialId);
        return (
          <Fragment key={c.materialId}>
            <tr className="sub">
              <td style={{ paddingInlineStart: `${depth * 1}rem` }}>{label(m)}</td>
              <td>{num(c.qty, 2)} {m ? t(`unit.${m.unit}`) : ''}</td>
              <td>{moneyRange(c.material)}</td>
              <td />
              <td />
            </tr>
            <ComponentRows components={c.components} depth={depth + 1} />
          </Fragment>
        );
      })}
    </>
  );
}

export default function EstimateView({ flat, est }: { flat: Flat; est: FlatEstimate }) {
  const { data, t, label, num, moneyRange, numRange } = useStore();
  if (!flat.rooms.length || !flat.steps.length) return <Empty>{t('estimate.empty')}</Empty>;
  const materials = new Map(data.materials.map((m) => [m.id, m]));

  return (
    <div>
      <div className="stats">
        <Stat lead label={t('estimate.total')} value={moneyRange(est.total)} />
        <Stat label={t('estimate.material')} value={moneyRange(est.material)} />
        <Stat label={t('estimate.worker')} value={moneyRange(est.worker)} />
        <Stat
          label={t('estimate.duration')}
          value={`${numRange(est.days)} ${t('common.days')}`}
          sub={t('estimate.durationHint', { days: `${numRange(est.sequentialDays)} ${t('common.days')}` })}
        />
      </div>

      <section className="card">
        <h2>{t('estimate.schedule')}</h2>
        <Schedule flat={flat} est={est} />
      </section>

      <section className="card">
        <h2>{t('estimate.byStep')}</h2>
        <div className="table-wrap">
          <table className="table stack">
            <thead>
              <tr>
                <th>{t('estimate.step')}</th>
                <th>{t('estimate.start')}</th>
                <th>{t('estimate.duration')}</th>
                <th>{t('estimate.material')}</th>
                <th>{t('estimate.worker')}</th>
                <th>{t('common.total')}</th>
              </tr>
            </thead>
            <tbody>
              {est.steps.map((s) => (
                <tr key={s.stepId}>
                  <td>{label(flat.steps.find((x) => x.id === s.stepId))}</td>
                  <td data-label={t('estimate.start')}>{numRange(s.start)}</td>
                  <td data-label={t('estimate.duration')}>{numRange(s.days)}</td>
                  <td data-label={t('estimate.material')}>{moneyRange(s.material)}</td>
                  <td data-label={t('estimate.worker')}>{moneyRange(s.worker)}</td>
                  <td data-label={t('common.total')}>{moneyRange(s.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2>{t('estimate.byMaterial')}</h2>
        <div className="table-wrap">
          <table className="table stack">
            <thead>
              <tr>
                <th>{t('materials.title')}</th>
                <th>{t('estimate.qty')}</th>
                <th>{t('estimate.material')}</th>
                <th>{t('estimate.worker')}</th>
                <th>{t('report.workerDays')}</th>
              </tr>
            </thead>
            <tbody>
              {est.materials.map((a) => {
                const m = materials.get(a.materialId);
                return (
                  <Fragment key={a.materialId}>
                    <tr>
                      <td>{label(m)}</td>
                      <td data-label={t('estimate.qty')}>{num(a.qty, 2)} {m ? t(`unit.${m.unit}`) : ''}</td>
                      <td data-label={t('estimate.material')}>{moneyRange(a.material)}</td>
                      <td data-label={t('estimate.worker')}>{moneyRange(a.worker)}</td>
                      <td data-label={t('report.workerDays')}>{numRange(a.days)}</td>
                    </tr>
                    <ComponentRows components={a.components} depth={1} />
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        {est.materials.some((a) => a.components.length) && <p className="hint">{t('estimate.componentsNote')}</p>}
      </section>

      <section className="card">
        <h2>{t('estimate.shopping')}</h2>
        <p className="muted">{t('estimate.shoppingHint')}</p>
        <div className="table-wrap">
          <table className="table stack">
            <thead>
              <tr>
                <th>{t('materials.title')}</th>
                <th>{t('estimate.qty')}</th>
                <th>{t('estimate.material')}</th>
              </tr>
            </thead>
            <tbody>
              {est.purchases.map((p) => {
                const m = materials.get(p.materialId);
                const unit = m ? t(`unit.${m.unit}`) : '';
                // a single direct use needs no breakdown
                const showSources = p.sources.length > 1 || p.sources[0]?.via.length > 0;
                return (
                  <Fragment key={p.materialId}>
                    <tr>
                      <td>{label(m)}</td>
                      <td data-label={t('estimate.qty')}>{num(p.qty, 2)} {unit}</td>
                      <td data-label={t('estimate.material')}>{moneyRange(p.material)}</td>
                    </tr>
                    {showSources &&
                      p.sources.map((s) => (
                        <tr key={`${s.stepId}/${s.via.join('/')}`} className="sub">
                          <td style={{ paddingInlineStart: '1rem' }}>
                            {label(flat.steps.find((x) => x.id === s.stepId))} ·{' '}
                            {s.via.length ? s.via.map((id) => label(materials.get(id))).join(' › ') : t('estimate.direct')}
                          </td>
                          <td>{num(s.qty, 2)} {unit}</td>
                          <td />
                        </tr>
                      ))}
                  </Fragment>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <th colSpan={2}>{t('common.total')}</th>
                <td>{moneyRange(est.material)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}

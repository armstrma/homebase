import React, { useEffect, useMemo, useState } from 'react';
import { useHomebase } from '../store/HomebaseContext';
import { useNavigation } from '../lib/navigation';
import { EmptyState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { triggerDownload } from '../lib/ics';
import {
  formatCurrency,
  formatShortDate,
  formatWholeCurrency,
  parseDollarsToCents,
  todayIso,
} from '../lib/dates';
import {
  DEFAULT_INFLATION_PERCENT,
  TIMELINE_YEARS,
  computeReserveStudy,
  formatAge,
  reserveCsv,
  type ReserveAssetRow,
} from '../lib/reserve';

interface InsightQuestion {
  id: string;
  question: string;
  View: React.FC;
}

/** Add a question here to list it under Insights. */
const QUESTIONS: InsightQuestion[] = [
  {
    id: 'maintenance-reserve',
    question: 'What does my maintenance reserve look like in terms of age and value?',
    View: ReserveAnswer,
  },
];

function questionFromHash(): string | null {
  const part = window.location.hash.replace(/^#\/?/, '').split('/')[1];
  return part && QUESTIONS.some((q) => q.id === part) ? part : null;
}

export const InsightsView: React.FC = () => {
  const [questionId, setQuestionId] = useState<string | null>(questionFromHash);

  useEffect(() => {
    const onChange = () => setQuestionId(questionFromHash());
    window.addEventListener('hashchange', onChange);
    window.addEventListener('popstate', onChange);
    return () => {
      window.removeEventListener('hashchange', onChange);
      window.removeEventListener('popstate', onChange);
    };
  }, []);

  const open = (id: string | null) => {
    const hash = id ? '#/insights/' + id : '#/insights';
    if (window.location.hash !== hash) window.history.pushState(null, '', hash);
    setQuestionId(id);
    window.scrollTo(0, 0);
  };

  const active = QUESTIONS.find((q) => q.id === questionId);

  if (active) {
    const Answer = active.View;
    return (
      <div>
        <button type="button" className="text-link insights-back" onClick={() => open(null)}>
          All questions
        </button>
        <div className="page-header">
          <h1 className="page-title insights-question">{active.question}</h1>
        </div>
        <Answer />
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Insights</h1>
      </div>
      <div className="list">
        {QUESTIONS.map((q) => (
          <button key={q.id} type="button" className="list-row list-row-link" onClick={() => open(q.id)}>
            <span className="list-row-title">{q.question}</span>
          </button>
        ))}
      </div>
    </div>
  );
};

const pct = (share: number) => Math.round(share * 100) + '%';

function yearsLabel(months: number): string {
  const years = months / 12;
  const rounded = Math.round(years * 10) / 10;
  return rounded + (rounded === 1 ? ' year' : ' years');
}

function ReserveAnswer() {
  const { assets, bills, billPayments, household, updateHouseholdReserve } = useHomebase();
  const { navigate } = useNavigation();
  const today = todayIso();

  const inflationPercent = household?.reserveInflationPercent ?? DEFAULT_INFLATION_PERCENT;
  const balanceCents = household?.reserveBalanceCents ?? null;
  const balanceAsOf = household?.reserveBalanceAsOf ?? null;

  const study = useMemo(
    () => computeReserveStudy(assets, { inflationPercent, balanceCents, asOfIso: today, bills, billPayments }),
    [assets, inflationPercent, balanceCents, today, bills, billPayments]
  );

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [inflationInput, setInflationInput] = useState('');
  const [balanceInput, setBalanceInput] = useState('');
  const [asOfInput, setAsOfInput] = useState(today);
  const [settingsError, setSettingsError] = useState('');

  const openSettings = () => {
    setInflationInput(String(inflationPercent));
    setBalanceInput(balanceCents === null ? '' : (balanceCents / 100).toFixed(2));
    setAsOfInput(balanceAsOf ?? today);
    setSettingsError('');
    setSettingsOpen(true);
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const inflation = Number(inflationInput);
    if (inflationInput.trim() === '' || !Number.isFinite(inflation) || inflation < 0 || inflation > 100) {
      setSettingsError('Enter an inflation rate from 0 to 100.');
      return;
    }
    const hasBalance = balanceInput.trim() !== '';
    if (hasBalance && (!Number.isFinite(Number(balanceInput)) || Number(balanceInput) < 0)) {
      setSettingsError('Enter zero or a positive reserve balance.');
      return;
    }
    if (hasBalance && !asOfInput) {
      setSettingsError('Enter the date of the reserve balance.');
      return;
    }
    try {
      await updateHouseholdReserve({
        reserveInflationPercent: inflation === DEFAULT_INFLATION_PERCENT ? null : inflation,
        reserveBalanceCents: hasBalance ? parseDollarsToCents(balanceInput) : null,
        reserveBalanceAsOf: hasBalance ? asOfInput : null,
      });
    } catch {
      setSettingsError('Could not save the reserve settings.');
      return;
    }
    setSettingsOpen(false);
  };

  if (study.assetCount === 0) {
    return (
      <EmptyState
        message={study.excludedCount > 0
          ? 'Every capitalized asset is excluded from the reserve.'
          : 'Add capitalized assets in Stuff to see the maintenance reserve.'}
        actionLabel="Go to Stuff"
        onAction={() => navigate('stuff')}
      />
    );
  }

  const count = study.assetCount;
  const dueRows = study.rows.filter((r) => r.dueNow);
  const dueAssets =
    dueRows.length +
    (dueRows.length === 1 ? ' asset past its useful life' : ' assets past their useful life') +
    ' (' + dueRows.map((r) => r.asset.name).join(', ') + ')';
  const hasLoans = study.rows.some((r) => r.loanBalanceCents !== null);
  const currentYear = Number(today.slice(0, 4));

  return (
    <div className="reserve">
      <div className="reserve-answer">
        <p>
          {count === 1
            ? 'Your asset is ' + pct(study.averageLifeUsed) + ' through its useful life.'
            : 'Your ' + count + ' assets are on average ' + pct(study.averageLifeUsed) + ' through their useful life.'}
        </p>
        <p className="num">Fully funded reserve today: {formatWholeCurrency(study.fullyFundedCents)}.</p>
        <p className="num">
          Set aside {formatWholeCurrency(study.monthlyContributionCents)}/month for future replacements.
        </p>
        {dueRows.length > 0 && (
          <p className="num">
            {study.balanceCents !== null && study.dueNowCents === 0
              ? 'Your reserve balance covers the ' +
                formatWholeCurrency(dueRows.reduce((sum, r) => sum + r.replacementCostCents, 0)) +
                ' due now for ' + dueAssets + '.'
              : formatWholeCurrency(study.dueNowCents) + ' is due now for ' + dueAssets + '.'}
          </p>
        )}
        {study.balanceCents !== null && (
          <p className="num">
            Reserve balance {formatWholeCurrency(study.balanceCents)}
            {balanceAsOf ? ' as of ' + formatShortDate(balanceAsOf) : ''}
            {study.fundedPercent !== null ? ', ' + Math.round(study.fundedPercent) + '% funded' : ''}
            {study.gapCents !== null && study.gapCents > 0 ? ', shortfall ' + formatWholeCurrency(study.gapCents) : ''}
            {study.gapCents !== null && study.gapCents < 0 ? ', surplus ' + formatWholeCurrency(-study.gapCents) : ''}
            {study.gapCents === 0 ? ', fully funded' : ''}.
          </p>
        )}
        <div className="reserve-settings-line">
          <span className="num muted">
            Inflation {study.inflationPercent}%/year
            {study.balanceCents === null ? ', no reserve balance recorded' : ''}
            {study.excludedCount > 0 ? ', ' + study.excludedCount + ' excluded' : ''}
          </span>
          <button type="button" className="btn btn-sm" onClick={openSettings}>Edit reserve settings</button>
        </div>
      </div>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Age and useful life</h2>
        </div>
        <div className="list">
          {study.rows.map((r) => (
            <div className="list-row reserve-life-row" key={r.asset.id}>
              <div className="list-row-main">
                <div className="reserve-life-head">
                  <span className="list-row-title">{r.asset.name}</span>
                  <span className="num reserve-life-status">{r.dueNow ? 'Due now' : yearsLabel(r.remainingMonths) + ' left'}</span>
                </div>
                <div
                  className="reserve-bar"
                  role="img"
                  aria-label={r.asset.name + ': ' + pct(r.lifeUsed) + ' of ' + r.asset.usefulLifeYears + '-year useful life used'}
                >
                  <div className={'reserve-bar-fill' + (r.dueNow ? ' due' : '')} style={{ width: pct(r.lifeUsed) }} />
                </div>
                <div className="list-row-meta num">
                  <span>{formatAge(r.ageMonths)} old of {r.asset.usefulLifeYears} {r.asset.usefulLifeYears === 1 ? 'year' : 'years'}</span>
                  <span>{pct(r.lifeUsed)} used</span>
                  <span>Book value {formatWholeCurrency(r.bookValueCents)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Replacements, next {TIMELINE_YEARS} years</h2>
        </div>
        {study.timeline.length === 0 ? (
          <p className="muted">No replacements expected in the next {TIMELINE_YEARS} years.</p>
        ) : (
          <div className="list">
            {study.timeline.map((group) => (
              <div className="list-row reserve-year" key={group.year}>
                <div className="list-row-main">
                  <div className="reserve-life-head">
                    <span className="list-row-title num">{group.year}</span>
                    <span className="num">{formatWholeCurrency(group.totalCents)}</span>
                  </div>
                  {group.rows.map((r) => (
                    <div className="list-row-meta num" key={r.asset.id}>
                      <span>{r.asset.name}</span>
                      <span>{formatWholeCurrency(r.replacementCostCents)}</span>
                      {r.dueNow && group.year === currentYear && <span>Due now</span>}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        {study.laterRows.length > 0 && (
          <p className="asset-total num">
            After {currentYear + TIMELINE_YEARS - 1}: {study.laterRows.map((r) => r.asset.name).join(', ')}, {formatWholeCurrency(study.laterTotalCents)}
          </p>
        )}
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Reserve table</h2>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => triggerDownload('homebase-maintenance-reserve.csv', reserveCsv(study), 'text/csv;charset=utf-8')}
          >
            Export CSV
          </button>
        </div>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Maintenance reserve table">
          <table className="data-table reserve-table">
            <thead>
              <tr>
                <th scope="col">Asset</th>
                <th scope="col">Age</th>
                <th scope="col" className="align-right">Life used</th>
                <th scope="col" className="align-right">Original cost</th>
                <th scope="col" className="align-right">Book value</th>
                <th scope="col" className="align-right">Replacement</th>
                <th scope="col" className="align-right">Year</th>
                <th scope="col" className="align-right">Per month</th>
                {hasLoans && <th scope="col" className="align-right">Loan balance</th>}
                {hasLoans && <th scope="col" className="align-right">Equity</th>}
              </tr>
            </thead>
            <tbody>
              {study.rows.map((r: ReserveAssetRow) => (
                <tr key={r.asset.id}>
                  <td>
                    {r.asset.name}
                    {r.dueNow && <span className="reserve-due">Due now</span>}
                  </td>
                  <td className="num">{formatAge(r.ageMonths)}</td>
                  <td className="num align-right">{pct(r.lifeUsed)}</td>
                  <td className="num align-right">{formatCurrency(r.originalCostCents)}</td>
                  <td className="num align-right">{formatCurrency(r.bookValueCents)}</td>
                  <td className="num align-right">
                    {formatCurrency(r.replacementCostCents)}
                    {r.replacementOverridden && <span className="reserve-due">Entered</span>}
                  </td>
                  <td className="num align-right">{r.replacementYear}</td>
                  <td className="num align-right">{r.dueNow ? 'Due now' : formatCurrency(r.monthlyContributionCents)}</td>
                  {hasLoans && <td className="num align-right">{r.loanBalanceCents === null ? '—' : formatCurrency(r.loanBalanceCents)}</td>}
                  {hasLoans && <td className="num align-right">{r.equityCents === null ? '—' : formatCurrency(r.equityCents)}</td>}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Total</td>
                <td />
                <td />
                <td className="num align-right">{formatCurrency(study.rows.reduce((s, r) => s + r.originalCostCents, 0))}</td>
                <td className="num align-right">{formatCurrency(study.rows.reduce((s, r) => s + r.bookValueCents, 0))}</td>
                <td className="num align-right">{formatCurrency(study.totalReplacementCents)}</td>
                <td />
                <td className="num align-right">{formatCurrency(study.monthlyContributionCents)}</td>
                {hasLoans && <td />}
                {hasLoans && <td />}
              </tr>
              {dueRows.length > 0 && (
                <tr>
                  <td>Due now total</td>
                  <td />
                  <td />
                  <td />
                  <td />
                  <td />
                  <td />
                  <td className="num align-right">{formatCurrency(study.dueNowCents)}</td>
                  {hasLoans && <td />}
                  {hasLoans && <td />}
                </tr>
              )}
            </tfoot>
          </table>
        </div>
        {hasLoans && <p className="asset-total">Loan balances and equity are shown for reference and are not part of the reserve math.</p>}
      </section>

      <section className="section reserve-method">
        <div className="section-head">
          <h2 className="section-title">Method</h2>
        </div>
        <ul>
          <li>Age counts from the placed-in-service month, which counts as the first month, the same way depreciation counts months.</li>
          <li>Replacement cost is the original cost, including additional costs, raised by {study.inflationPercent}% a year until the replacement year. An entered replacement cost replaces that estimate.</li>
          <li>The fully funded reserve is each replacement cost times the share of its useful life already used.</li>
          <li>The monthly and annual set-aside include only assets with useful life remaining. The monthly amount is a straight-line sinking fund: replacement cost minus the allocated reserve, divided by the months left. The annual amount is twelve times the monthly amount.</li>
          <li>Assets with no useful life remaining need a one-time amount now: the replacement cost minus the allocated reserve.</li>
          <li>A recorded balance is allocated first to assets that are due now. Any remainder is shared among future replacements in proportion to each asset's fully funded amount. No asset receives more than its replacement cost.</li>
          <li>Book value is cost minus straight-line depreciation. It is not market value.</li>
        </ul>
      </section>

      <Modal open={settingsOpen} title="Reserve settings" onClose={() => setSettingsOpen(false)}>
        <form onSubmit={(e) => void saveSettings(e)} className="form-grid">
          <div className="field">
            <label htmlFor="rs-inflation">Replacement cost inflation (% per year)</label>
            <input
              id="rs-inflation"
              type="number"
              step="0.1"
              min="0"
              max="100"
              className="input num"
              value={inflationInput}
              onChange={(e) => setInflationInput(e.target.value)}
            />
          </div>
          <div className="form-grid form-grid-2">
            <div className="field">
              <label htmlFor="rs-balance">Current reserve balance (USD, optional)</label>
              <input
                id="rs-balance"
                type="number"
                step="0.01"
                min="0"
                className="input num"
                value={balanceInput}
                onChange={(e) => setBalanceInput(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="rs-asof">Balance as of</label>
              <input
                id="rs-asof"
                type="date"
                className="input"
                value={asOfInput}
                onChange={(e) => setAsOfInput(e.target.value)}
                disabled={balanceInput.trim() === ''}
              />
            </div>
          </div>
          {settingsError && <p className="form-error" role="alert">{settingsError}</p>}
          <div className="modal-footer">
            <button type="button" className="btn" onClick={() => setSettingsOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save settings</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

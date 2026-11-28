import { useEffect, useState } from 'react';
import Login from './pages/Login';
import Transactions from './pages/Transactions';
import Budgets from './pages/Budgets';
import Reports from './pages/Reports';
import api from './api/client';

const pages = ['dashboard', 'add', 'history', 'budgets', 'reports'];

const currencies = [
  ['GBP', 'GBP — £'],
  ['USD', 'USD — $'],
  ['EUR', 'EUR — €'],
  ['CHF', 'CHF — Swiss franc'],
];

const labels = {
  en: {
    title: 'Budgeting & Expense Tracker',
    account: 'Account',
    appearance: 'Appearance',
    language: 'Language',
    currency: 'Currency',
    ratePublished: 'Rate published',
    rateCached: 'Cached rate',
    rateUnavailable: 'Exchange rate unavailable. Showing GBP.',
    dark: 'Dark',
    light: 'Light',
    logout: 'Log out',
    dashboard: 'Dashboard',
    add: 'Add transaction',
    history: 'Transaction history',
    budgets: 'Budgets',
    reports: 'Reports',
    balance: 'Balance',
    income: 'Total income',
    expenses: 'Total expenses',
    viewIncome: 'View income',
    viewExpenses: 'View expenses',
    spending: 'Spending by category',
    empty: 'No expenses recorded for this period.',
    loading: 'Loading dashboard…',
    error: 'Could not load the dashboard.',
    retry: 'Try again',
    month: 'Month',
    comparison: 'Compared with the previous month',
    monthToDate: 'Month to date',
    fullMonth: 'Full month',
    previousSpending: 'Previous spending',
    unchanged: 'Spending is unchanged.',
    more: 'more spent',
    less: 'less spent',
    trend: 'Spending over 12 months',
  },
  es: {
    title: 'Control de presupuestos y gastos',
    account: 'Cuenta',
    appearance: 'Apariencia',
    language: 'Idioma',
    currency: 'Moneda',
    ratePublished: 'Tipo de cambio publicado',
    rateCached: 'Tipo de cambio guardado',
    rateUnavailable: 'Tipo de cambio no disponible. Se muestran importes en GBP.',
    dark: 'Oscuro',
    light: 'Claro',
    logout: 'Cerrar sesión',
    dashboard: 'Resumen',
    add: 'Añadir movimiento',
    history: 'Historial de movimientos',
    budgets: 'Presupuestos',
    reports: 'Informes',
    balance: 'Saldo',
    income: 'Ingresos totales',
    expenses: 'Gastos totales',
    viewIncome: 'Ver ingresos',
    viewExpenses: 'Ver gastos',
    spending: 'Gastos por categoría',
    empty: 'No hay gastos registrados en este periodo.',
    loading: 'Cargando el resumen…',
    error: 'No se pudo cargar el resumen.',
    retry: 'Volver a intentar',
    month: 'Mes',
    comparison: 'Comparación con el mes anterior',
    monthToDate: 'En lo que va del mes',
    fullMonth: 'Mes completo',
    previousSpending: 'Gastos del mes anterior',
    unchanged: 'Los gastos no han cambiado.',
    more: 'más de gasto',
    less: 'menos de gasto',
    trend: 'Gastos de los últimos 12 meses',
  },
  fr: {
    title: 'Suivi du budget et des dépenses',
    account: 'Compte',
    appearance: 'Apparence',
    language: 'Langue',
    currency: 'Devise',
    ratePublished: 'Taux publié',
    rateCached: 'Taux en cache',
    rateUnavailable: 'Taux de change indisponible. Les montants sont affichés en GBP.',
    dark: 'Sombre',
    light: 'Clair',
    logout: 'Se déconnecter',
    dashboard: 'Tableau de bord',
    add: 'Ajouter une opération',
    history: 'Historique des opérations',
    budgets: 'Budgets',
    reports: 'Rapports',
    balance: 'Solde',
    income: 'Total des revenus',
    expenses: 'Total des dépenses',
    viewIncome: 'Voir les revenus',
    viewExpenses: 'Voir les dépenses',
    spending: 'Dépenses par catégorie',
    empty: 'Aucune dépense enregistrée pour cette période.',
    loading: 'Chargement du tableau de bord…',
    error: 'Impossible de charger le tableau de bord.',
    retry: 'Réessayer',
    month: 'Mois',
    comparison: 'Comparaison avec le mois précédent',
    monthToDate: 'Depuis le début du mois',
    fullMonth: 'Mois complet',
    previousSpending: 'Dépenses du mois précédent',
    unchanged: 'Les dépenses sont inchangées.',
    more: 'de dépenses en plus',
    less: 'de dépenses en moins',
    trend: 'Dépenses sur 12 mois',
  },
};

function monthKey(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${date.getFullYear()}-${month}`;
}

function monthDate(month, monthsBack = 0) {
  const [year, monthNumber] = month.split('-').map(Number);
  return new Date(year, monthNumber - 1 - monthsBack, 1);
}

function summariseMonth(transactions, month, lastDay = 31) {
  let income = 0;
  let expenses = 0;
  const categories = new Map();

  for (const transaction of transactions) {
    const date = transaction.date;

    if (!date.startsWith(`${month}-`) || Number(date.slice(8, 10)) > lastDay) {
      continue;
    }

    // Add amounts in hundredths to avoid rounding errors while summing.
    const amount = Math.round(Number(transaction.amount) * 100);

    if (transaction.transactionType === 'income') {
      income += amount;
    } else if (transaction.transactionType === 'expense') {
      expenses += amount;
      const category = transaction.category.trim().toLowerCase();
      categories.set(category, (categories.get(category) ?? 0) + amount);
    }
  }

  return {
    income,
    expenses,
    balance: income - expenses,
    spending: [...categories.entries()].sort((first, second) => second[1] - first[1]),
  };
}

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(
    () => Boolean(localStorage.getItem('token'))
  );
  const [page, setPage] = useState('dashboard');
  const [historyType, setHistoryType] = useState('');
  const [transactions, setTransactions] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState(() => monthKey(new Date()));
  const [dashboardError, setDashboardError] = useState(false);

  const [theme, setTheme] = useState(
    () => localStorage.getItem('trackerTheme') === 'light' ? 'light' : 'dark'
  );
  const [language, setLanguage] = useState(() => {
    const saved = localStorage.getItem('trackerLanguage');
    return ['en', 'es', 'fr'].includes(saved) ? saved : 'en';
  });
  const [currency, setCurrency] = useState(() => {
    const saved = localStorage.getItem('trackerCurrency');
    return currencies.some(([code]) => code === saved) ? saved : 'GBP';
  });
  const [exchangeQuote, setExchangeQuote] = useState(null);

  const text = labels[language];
  const rate = currency === 'GBP' ? 1 : exchangeQuote?.rates?.[currency];

  const formatter = new Intl.NumberFormat(
    { en: 'en-GB', es: 'es-ES', fr: 'fr-FR' }[language],
    { style: 'currency', currency: rate ? currency : 'GBP' }
  );
  const money = {
    format: amount => formatter.format(Number(amount) * (rate ?? 1)),
    resolvedOptions: () => formatter.resolvedOptions(),
  };
  const monthFormatter = new Intl.DateTimeFormat(language, {
    month: 'short',
    year: 'numeric',
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('trackerTheme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('trackerLanguage', language);
  }, [language]);

  useEffect(() => {
    localStorage.setItem('trackerCurrency', currency);
  }, [currency]);

  useEffect(() => {
    if (!isAuthenticated) return;

    const controller = new AbortController();

    async function refreshRates() {
      try {
        const { data } = await api.get('/exchange-rates', {
          signal: controller.signal,
        });

        if (!controller.signal.aborted) setExchangeQuote(data);
      } catch {
        if (!controller.signal.aborted) setExchangeQuote(null);
      }
    }

    refreshRates();
    const timer = setInterval(refreshRates, 5 * 60 * 1000);

    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [isAuthenticated]);

  function handleLogout() {
    localStorage.removeItem('token');
    localStorage.removeItem('userId');
    setIsAuthenticated(false);
    setPage('dashboard');
    setHistoryType('');
    setTransactions(null);
    setExchangeQuote(null);
    setSelectedMonth(monthKey(new Date()));
    setDashboardError(false);
  }

  async function fetchDashboard() {
    const token = localStorage.getItem('token');

    try {
      const { data } = await api.get('/transactions');
      if (localStorage.getItem('token') !== token) return;

      setTransactions(data);
      setDashboardError(false);
    } catch (error) {
      if (localStorage.getItem('token') !== token) return;

      if (error.response?.status === 401) {
        handleLogout();
      } else {
        setDashboardError(true);
      }
    }
  }

  useEffect(() => {
    if (isAuthenticated) fetchDashboard();
  }, [isAuthenticated]);

  function openPage(nextPage, type = '') {
    setHistoryType(type);
    setPage(nextPage);
  }

  if (!isAuthenticated) {
    return <Login onLoginSuccess={() => setIsAuthenticated(true)} />;
  }

  const today = new Date();
  const currentMonth = monthKey(today);
  const isCurrentMonth = selectedMonth === currentMonth;
  const lastDay = isCurrentMonth ? today.getDate() : 31;
  const previousMonth = monthDate(selectedMonth, 1);

  const dashboard = transactions
    ? summariseMonth(transactions, selectedMonth, lastDay)
    : null;

  const previousExpenses = transactions
    ? summariseMonth(transactions, monthKey(previousMonth), lastDay).expenses
    : 0;

  const difference = dashboard ? dashboard.expenses - previousExpenses : 0;

  const trend = transactions && page === 'dashboard'
    ? Array.from({ length: 12 }, (_, index) => {
        const date = monthDate(selectedMonth, 11 - index);
        const key = monthKey(date);
        const cutoff = key === currentMonth ? today.getDate() : 31;

        return {
          key,
          label: monthFormatter.format(date),
          expenses: summariseMonth(transactions, key, cutoff).expenses,
        };
      })
    : [];

  const chartMax = Math.max(1, ...trend.map(month => month.expenses));

  return (
    <div className="tracker" lang={language}>
      <header className="tracker-header">
        <h1>{text.title}</h1>

        <details className="account">
          <summary>
            <span className="avatar" aria-hidden="true">A</span> {text.account}
          </summary>

          <div className="account-panel">
            <label htmlFor="theme">{text.appearance}</label>
            <select id="theme" value={theme} onChange={event => setTheme(event.target.value)}>
              <option value="dark">{text.dark}</option>
              <option value="light">{text.light}</option>
            </select>

            <label htmlFor="language">{text.language}</label>
            <select
              id="language"
              value={language}
              onChange={event => setLanguage(event.target.value)}
            >
              <option value="en" lang="en">English</option>
              <option value="es" lang="es">Español</option>
              <option value="fr" lang="fr">Français</option>
            </select>

            <label htmlFor="currency">{text.currency}</label>
            <select
              id="currency"
              value={currency}
              onChange={event => setCurrency(event.target.value)}
            >
              {currencies.map(([code, label]) => (
                <option key={code} value={code}>{label}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleLogout}
              style={{ backgroundColor: '#b91c1c', color: '#fff', borderColor: '#b91c1c' }}
            >
              {text.logout}
            </button>
          </div>
        </details>
      </header>

      <nav className="tracker-nav">
        {pages.map(id => (
          <button
            key={id}
            type="button"
            aria-current={page === id ? 'page' : undefined}
            onClick={() => openPage(id)}
          >
            {text[id]}
          </button>
        ))}
      </nav>

      {currency !== 'GBP' && (
        <p role="status">
          {rate
            ? `${exchangeQuote.stale ? text.rateCached : text.ratePublished} · ${
                new Date(exchangeQuote.timestamp * 1000).toLocaleString(language)
              }`
            : text.rateUnavailable}
        </p>
      )}

      <main lang={page === 'dashboard' ? language : 'en'}>
        {page === 'dashboard' && (
          <>
            <div className="page-heading">
              <h2>{text.dashboard}</h2>
              <button className="primary" type="button" onClick={() => openPage('add')}>
                + {text.add}
              </button>
            </div>

            <div style={{ marginBottom: '16px' }}>
              <label>
                {text.month}{' '}
                <input
                  type="month"
                  value={selectedMonth}
                  max={currentMonth}
                  onChange={event => {
                    const month = event.target.value;
                    if (month && month <= currentMonth) setSelectedMonth(month);
                  }}
                />
              </label>
            </div>

            {dashboardError ? (
              <div>
                <p role="alert">{text.error}</p>
                <button type="button" onClick={fetchDashboard}>{text.retry}</button>
              </div>
            ) : dashboard ? (
              <>
                <div className="summary-grid">
                  <div className="summary-card balance-card">
                    <span>{text.balance}</span>
                    <strong className={dashboard.balance < 0 ? 'negative' : ''}>
                      {money.format(dashboard.balance / 100)}
                    </strong>
                  </div>

                  <button
                    className="summary-card"
                    type="button"
                    onClick={() => openPage('history', 'income')}
                  >
                    <span>{text.income}</span>
                    <strong className="positive">{money.format(dashboard.income / 100)}</strong>
                    <small>{text.viewIncome} →</small>
                  </button>

                  <button
                    className="summary-card"
                    type="button"
                    onClick={() => openPage('history', 'expense')}
                  >
                    <span>{text.expenses}</span>
                    <strong>{money.format(dashboard.expenses / 100)}</strong>
                    <small>{text.viewExpenses} →</small>
                  </button>
                </div>

                <section className="panel">
                  <h3>{text.comparison}</h3>
                  <p>
                    {isCurrentMonth ? text.monthToDate : text.fullMonth} ·{' '}
                    {text.previousSpending} ({monthFormatter.format(previousMonth)}) ·{' '}
                    <strong>{money.format(previousExpenses / 100)}</strong>
                  </p>
                  <p>
                    {difference === 0
                      ? text.unchanged
                      : `${money.format(Math.abs(difference) / 100)} ${difference > 0 ? text.more : text.less}`}
                  </p>
                </section>

                <section className="panel spending-panel">
                  <h3>{text.spending}</h3>
                  {dashboard.spending.length === 0 && <p>{text.empty}</p>}

                  {dashboard.spending.map(([category, amount]) => {
                    const name = category.charAt(0).toUpperCase() + category.slice(1);

                    return (
                      <label className="chart-row" key={category}>
                        <span>{name}</span>
                        <strong>{money.format(amount / 100)}</strong>
                        <meter min={0} max={dashboard.spending[0][1] || 1} value={amount} />
                      </label>
                    );
                  })}
                </section>

                <section className="panel spending-panel">
                  <h3>{text.trend}</h3>
                  {trend.map(month => (
                    <label className="chart-row" key={month.key}>
                      <span>{month.label}</span>
                      <strong>{money.format(month.expenses / 100)}</strong>
                      <meter min={0} max={chartMax} value={month.expenses} />
                    </label>
                  ))}
                </section>
              </>
            ) : (
              <p>{text.loading}</p>
            )}
          </>
        )}

        {(page === 'add' || page === 'history') && (
          <Transactions
            key={page}
            view={page}
            typeFilter={historyType}
            onTypeChange={setHistoryType}
            onChange={fetchDashboard}
            money={money}
          />
        )}

        {page === 'budgets' && <Budgets money={money} />}
        {page === 'reports' && <Reports money={money} />}
      </main>
    </div>
  );
}
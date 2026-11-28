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
    empty: 'No expenses recorded yet.',
    loading: 'Loading dashboard…',
    error: 'Could not load the dashboard.',
    retry: 'Try again',
  },
  es: {
    title: 'Control de presupuestos y gastos',
    account: 'Cuenta',
    appearance: 'Apariencia',
    language: 'Idioma',
    currency: 'Moneda',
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
    empty: 'Todavía no hay gastos registrados.',
    loading: 'Cargando el resumen…',
    error: 'No se pudo cargar el resumen.',
    retry: 'Volver a intentar',
  },
  fr: {
    title: 'Suivi du budget et des dépenses',
    account: 'Compte',
    appearance: 'Apparence',
    language: 'Langue',
    currency: 'Devise',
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
    empty: 'Aucune dépense enregistrée.',
    loading: 'Chargement du tableau de bord…',
    error: 'Impossible de charger le tableau de bord.',
    retry: 'Réessayer',
  },
};

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(
    () => Boolean(localStorage.getItem('token'))
  );
  const [page, setPage] = useState('dashboard');
  const [historyType, setHistoryType] = useState('');
  const [dashboard, setDashboard] = useState(null);
  const [spending, setSpending] = useState([]);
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
    return currencies.some(([code]) => code === saved) ? saved : 'USD';
  });

  const text = labels[language];
  const money = new Intl.NumberFormat(
    { en: 'en-US', es: 'es-ES', fr: 'fr-FR' }[language],
    { style: 'currency', currency }
  );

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

  function handleLogout() {
    localStorage.removeItem('token');
    localStorage.removeItem('userId');
    setIsAuthenticated(false);
    setPage('dashboard');
    setHistoryType('');
    setDashboard(null);
    setSpending([]);
    setDashboardError(false);
  }

  async function fetchDashboard() {
    const token = localStorage.getItem('token');

    try {
      const [summary, transactions] = await Promise.all([
        api.get('/dashboard'),
        api.get('/transactions'),
      ]);

      if (localStorage.getItem('token') !== token) return;

      const totals = new Map();

      for (const transaction of transactions.data) {
        if (transaction.transactionType !== 'expense') continue;

        const category = transaction.category.trim().toLowerCase();
        const amount = Number(transaction.amount);
        totals.set(category, (totals.get(category) ?? 0) + amount);
      }

      setDashboard(summary.data);
      setSpending([...totals.entries()].sort((a, b) => b[1] - a[1]));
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
            <select id="language" value={language} onChange={event => setLanguage(event.target.value)}>
              <option value="en" lang="en">English</option>
              <option value="es" lang="es">Español</option>
              <option value="fr" lang="fr">Français</option>
            </select>

            <label htmlFor="currency">{text.currency}</label>
            <select id="currency" value={currency} onChange={event => setCurrency(event.target.value)}>
              {currencies.map(([code, label]) => (
                <option key={code} value={code}>{label}</option>
              ))}
            </select>

            <button type="button" onClick={handleLogout}>{text.logout}</button>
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

      <main lang={page === 'dashboard' ? language : 'en'}>
        {page === 'dashboard' && (
          <>
            <div className="page-heading">
              <h2>{text.dashboard}</h2>
              <button className="primary" type="button" onClick={() => openPage('add')}>
                + {text.add}
              </button>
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
                      {money.format(dashboard.balance)}
                    </strong>
                  </div>

                  <button
                    className="summary-card"
                    type="button"
                    onClick={() => openPage('history', 'income')}
                  >
                    <span>{text.income}</span>
                    <strong className="positive">{money.format(dashboard.total_income)}</strong>
                    <small>{text.viewIncome} →</small>
                  </button>

                  <button
                    className="summary-card"
                    type="button"
                    onClick={() => openPage('history', 'expense')}
                  >
                    <span>{text.expenses}</span>
                    <strong>{money.format(dashboard.total_expenses)}</strong>
                    <small>{text.viewExpenses} →</small>
                  </button>
                </div>

                <section className="panel spending-panel">
                  <h3>{text.spending}</h3>
                  {spending.length === 0 && <p>{text.empty}</p>}

                  {spending.map(([category, amount]) => {
                    const name = category.charAt(0).toUpperCase() + category.slice(1);

                    return (
                      <label className="chart-row" key={category}>
                        <span>{name}</span>
                        <strong>{money.format(amount)}</strong>
                        <meter min={0} max={spending[0][1] || 1} value={amount} />
                      </label>
                    );
                  })}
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
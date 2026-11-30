import { useEffect, useState } from "react";
import api from "../api/client";

import { categoryOptions } from "./Settings";

const paymentMethods = ["Card", "Cash", "Bank transfer", "Direct debit", "Other"];
const suggestedAmounts = [5, 10, 20, 25, 50, 100];

const emptyForm = {
  amount: "",
  currency: "GBP",
  transaction_type: "expense",
  category: "",
  date: "",
  payment_method: "",
  notes: "",
};

export default function Transactions({
  view,
  typeFilter,
  onTypeChange,
  onChange,
  categoryPreferences,
  formatDate,
  currencies,
  exchangeRates,
}) {
  const [form, setForm] = useState(emptyForm);
  const [transactions, setTransactions] = useState([]);
  const [search, setSearch] = useState("");
  const [historyCurrency, setHistoryCurrency] = useState(() => {
    const saved = localStorage.getItem("trackerHistoryCurrency");
    return currencies.some(([code]) => code === saved) ? saved : "GBP";
  });
  const historyRate = historyCurrency === "GBP" ? 1 : exchangeRates?.[historyCurrency];
  const historyMoney = new Intl.NumberFormat("en-GB", {
    style: "currency", currency: historyCurrency, currencyDisplay: "code",
  });
  const [categoryFilter, setCategoryFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [monthFilter, setMonthFilter] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(view === "history");

  // Loads the user's saved transactions when the view opens and cancels the request if they switch pages early
  useEffect(() => {
    const controller = new AbortController();

    api.get("/transactions", { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setTransactions(data);
      })
      .catch(() => {
        if (!controller.signal.aborted && view === "history") {
          setError("Could not load transactions.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [view]);

  function updateField(event) {
    const { name, value } = event.target;
    setForm(previous => ({ ...previous, [name]: value }));
  }

  // Checks the inputs, sends the new transaction to the backend, and updates the dashboard totals
  async function addTransaction(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    const category = form.category.trim();
    const paymentMethod = form.payment_method.trim();

    if (!category || !paymentMethod) {
      setError("Enter a category and payment method.");
      return;
    }

    setSaving(true);

    try {
      await api.post("/transactions", {
        ...form,
        amount: Number(form.amount),
        category,
        payment_method: paymentMethod,
      });

      setTransactions(previous => [
        ...previous,
        { category, transactionType: form.transaction_type },
      ]);
      setForm(emptyForm);
      setSuccess("Transaction added successfully.");
      onChange();
    } catch (error) {
      const detail = error.response?.data?.detail;
      setError(typeof detail === "string" ? detail : "Could not add the transaction.");
    } finally {
      setSaving(false);
    }
  }

  // Deletes the chosen transaction from the database and removes it from the list on screen
  async function deleteTransaction(id) {
    setError("");

    try {
      await api.delete(`/transactions/${id}`);
      setTransactions(previous =>
        previous.filter(transaction => transaction.transactionID !== id)
      );
      onChange();
    } catch {
      setError("Could not delete the transaction.");
    }
  }

  // Collects unique categories, payment methods, and months from the user's transactions for the filter dropdowns
  const categories = categoryOptions(
    categoryPreferences,
    form.transaction_type,
    transactions.filter(row => row.transactionType === form.transaction_type).map(row => row.category)
  );
  const historyCategories = [...new Set(transactions.map(row => row.category.trim().toLowerCase()))].filter(Boolean).sort();
  const historyMethods = [...new Set(transactions.map(row => (row.paymentMethod ?? "").trim().toLowerCase()))].filter(Boolean).sort();
  const historyMonths = [...new Set(transactions.map(row => row.date.slice(0, 7)))].sort().reverse();

  // Filters the loaded transactions in memory by type, category, payment method, month, and search text
  const searchText = search.trim().toLowerCase();
  const matching = transactions.filter(transaction => {
    const text = [transaction.category, transaction.paymentMethod, transaction.notes]
      .join(" ")
      .toLowerCase();

    return (!typeFilter || transaction.transactionType === typeFilter)
      && (!categoryFilter || transaction.category.trim().toLowerCase() === categoryFilter)
      && (!methodFilter || (transaction.paymentMethod ?? "").trim().toLowerCase() === methodFilter)
      && (!monthFilter || transaction.date.slice(0, 7) === monthFilter)
      && text.includes(searchText);
  });

  return (
    <section className="panel">
      <h2>{view === "add" ? "Manage Transactions" : "Transaction history"}</h2>
      {error && <p className="negative" role="alert">{error}</p>}
      {success && <p className="positive" role="status">{success}</p>}

      {view === "add" ? (
        <form className="transaction-form" onSubmit={addTransaction}>
          <label>
            Amount
            <input
              name="amount"
              type="number"
              min="0.01"
              step="0.01"
              list="amount-suggestions"
              value={form.amount}
              onChange={updateField}
              required
            />
          </label>

          <label>
            Transaction currency
            <select name="currency" value={form.currency} onChange={updateField}>
              <option value="GBP">GBP — British pound</option>
              <option value="USD">USD — US dollar</option>
              <option value="EUR">EUR — Euro</option>
              <option value="CHF">CHF — Swiss franc</option>
            </select>
          </label>

          <label>
            Type
            <select name="transaction_type" value={form.transaction_type} onChange={updateField}>
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
          </label>

          <label>
            Category
            <input
              name="category"
              list="category-suggestions"
              value={form.category}
              onChange={updateField}
              placeholder="Choose or type a category"
              required
            />
          </label>

          <label>
            Date
            <input name="date" type="date" value={form.date} onChange={updateField} required />
          </label>

          <label>
            Payment method
            <input
              name="payment_method"
              list="payment-suggestions"
              value={form.payment_method}
              onChange={updateField}
              placeholder="Choose or type a method"
              required
            />
          </label>

          <label>
            Notes
            <input name="notes" value={form.notes} onChange={updateField} placeholder="Optional notes" />
          </label>

          <datalist id="amount-suggestions">
            {suggestedAmounts.map(amount => <option key={amount} value={amount} />)}
          </datalist>

          <datalist id="category-suggestions">
            {categories.map(category => (
              <option key={category} value={category} />
            ))}
          </datalist>

          <datalist id="payment-suggestions">
            {paymentMethods.map(method => <option key={method} value={method} />)}
          </datalist>

          <button className="primary" type="submit" disabled={saving}>
            {saving ? "Saving…" : "Add transaction"}
          </button>
        </form>
      ) : (
        <>
          <div className="history-filters">
            <label>
              Search
              <input
                type="search"
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder="Category, method or notes"
              />
            </label>

            <label>
              Type
              <select value={typeFilter} onChange={event => onTypeChange(event.target.value)}>
                <option value="">All types</option>
                <option value="income">Income</option>
                <option value="expense">Expense</option>
              </select>
            </label>
            <label>
              Category
              <select value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)}>
                <option value="">All categories</option>
                {historyCategories.map(value => <option key={value}>{value}</option>)}
              </select>
            </label>
            <label>
              Payment method
              <select value={methodFilter} onChange={event => setMethodFilter(event.target.value)}>
                <option value="">All methods</option>
                {historyMethods.map(value => <option key={value}>{value}</option>)}
              </select>
            </label>
            <label>
              Month
              <select value={monthFilter} onChange={event => setMonthFilter(event.target.value)}>
                <option value="">All months</option>
                {historyMonths.map(value => <option key={value}>{value}</option>)}
              </select>
            </label>
          </div>

          <div className="history-filters">
            <label>
              History currency
              <select value={historyCurrency} onChange={event => {
                const code = event.target.value;
                localStorage.setItem("trackerHistoryCurrency", code);
                setHistoryCurrency(code);
              }}>
                {currencies.map(([code, label]) => (
                  <option key={code} value={code}>{label}</option>
                ))}
              </select>
            </label>
          </div>
          {!historyRate && <p role="status">Exchange rate unavailable for {historyCurrency}.</p>}

          {loading ? (
            <p>Loading transactions…</p>
          ) : matching.length === 0 ? (
            !error && <p>No matching transactions.</p>
          ) : (
            <div className="table-scroll">
              <table className="history-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Category</th>
                    <th>Type</th>
                    <th>Original amount</th>
                    <th>Converted amount ({historyCurrency})</th>
                    <th>Method</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {matching.map(transaction => (
                    <tr key={transaction.transactionID}>
                      <td>{formatDate(transaction.date)}</td>
                      <td>{transaction.category}</td>
                      <td>{transaction.transactionType === "income" ? "Income" : "Expense"}</td>
                      <td>
                        {new Intl.NumberFormat("en-GB", {
                          style: "currency",
                          currency: transaction.currency ?? "GBP",
                          currencyDisplay: "code",
                        }).format(transaction.originalAmount ?? transaction.amount)}
                      </td>
                      <td>{historyRate ? historyMoney.format(transaction.amount * historyRate) : "-"}</td>
                      <td>{transaction.paymentMethod}</td>
                      <td>
                        <button
                          type="button"
                          onClick={() => deleteTransaction(transaction.transactionID)}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
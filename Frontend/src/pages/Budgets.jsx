import { useEffect, useState } from "react";
import api from "../api/client";
import { categoryOptions } from "./Settings";

const defaultMoney = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

export default function Budgets({ money = defaultMoney, categoryPreferences }) {
  const [budgets, setBudgets] = useState([]);
  const [category, setCategory] = useState("");
  const [limit, setLimit] = useState("");
  const [threshold, setThreshold] = useState(80);
  const [warningEdits, setWarningEdits] = useState({});
  const [customCategories, setCustomCategories] = useState([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const categories = categoryOptions(categoryPreferences, "expense", customCategories);

  // Gets all saved budgets and checks each one's spending status so the progress bars stay up to date
  async function loadBudgets() {
    try {
      const { data } = await api.get("/budgets");
      const withStatus = await Promise.all(data.map(async budget => {
        try {
          const { data: result } = await api.get(`/budgets/${budget.budgetID}/status`);
          return { ...budget, status: result.budget_status, message: result.message };
        } catch {
          return { ...budget, status: null, message: "Could not load spending." };
        }
      }));
      setBudgets(withStatus);
    } catch {
      setError("Could not load budgets.");
    }
  }

  useEffect(() => {
    loadBudgets();

    api.get("/transactions")
      .then(({ data }) => {
        setCustomCategories(
          data.filter(row => row.transactionType === "expense").map(row => row.category)
        );
      })
      .catch(() => {});
  }, []);

  // Creates a new budget or updates the warning threshold on an existing one
  async function saveBudget(event, budget) {
    event.preventDefault();
    setError("");
    setMessage("");

    try {
      if (budget) {
        const { budgetID, budgetLimit } = budget;

        await api.put(`/budgets/${budgetID}`, {
          category: budget.category,
          budget_limit: budgetLimit,
          warning_threshold: Number(warningEdits[budgetID] ?? budget.warningThreshold),
        });

        setWarningEdits(previous => {
          const next = { ...previous };
          delete next[budgetID];
          return next;
        });
        setMessage("Warning threshold updated.");
      } else {
        await api.post("/budgets", {
          category: category.trim(),
          budget_limit: Number(limit),
          warning_threshold: Number(threshold),
        });

        setCustomCategories(previous => [...previous, category.trim()]);
        setCategory("");
        setLimit("");
        setThreshold(80);
        setMessage("Budget added.");
      }

      await loadBudgets();
    } catch (error) {
      const detail = error.response?.data?.detail;
      setError(typeof detail === "string" ? detail : "Could not save the budget.");
    }
  }

  // Deletes a budget by ID and reloads the list on screen
  async function removeBudget(id) {
    setError("");
    setMessage("");

    try {
      await api.delete(`/budgets/${id}`);
      await loadBudgets();
    } catch {
      setError("Could not remove the budget.");
    }
  }

  return (
    <section className="panel">
      <h2>Budgets</h2>
      {error && <p className="negative" role="alert">{error}</p>}
      {message && <p className="positive" role="status">{message}</p>}

      <form className="transaction-form" onSubmit={event => saveBudget(event)}>
        <label>
          Category
          <input
            list="budget-categories"
            value={category}
            onChange={event => setCategory(event.target.value)}
            placeholder="Choose or type a category"
            required
          />
        </label>
        <datalist id="budget-categories">
          {categories.map(name => <option key={name} value={name} />)}
        </datalist>

        <label>
          Monthly limit (GBP)
          <input type="number" min="0.01" step="0.01" value={limit}
            onChange={event => setLimit(event.target.value)} required />
        </label>

        <label>
          Warn at (%)
          <input type="number" min="1" max="100" step="1" value={threshold}
            onChange={event => setThreshold(event.target.value)} required />
        </label>

        <button className="primary" type="submit">Add budget</button>
      </form>

      <h3 style={{ marginTop: "24px" }}>Spending this month</h3>
      {budgets.length === 0 && <p>No budgets yet.</p>}

      {budgets.map(budget => (
        <article
          key={budget.budgetID}
          className="panel"
          style={{ background: "var(--raised)", color: "var(--text)" }}
        >
          <h3>{budget.category}</h3>

          {budget.status && (
            <>
              <p>
                {money.format(budget.status.total_spending)} spent of{" "}
                {money.format(budget.budgetLimit)}
              </p>
              <progress
                aria-label={`${budget.category} budget used`}
                value={Math.min(100, budget.status.percentage_used)}
                max={100}
                style={{ width: "100%" }}
              />
            </>
          )}

          <p>{budget.message}</p>

          <form className="history-filters" onSubmit={event => saveBudget(event, budget)}>
            <label>
              Warn at (%)
              <input
                type="number"
                min="1"
                max="100"
                step="1"
                value={warningEdits[budget.budgetID] ?? budget.warningThreshold}
                onChange={event => {
                  const value = event.target.value;
                  setWarningEdits(previous => ({ ...previous, [budget.budgetID]: value }));
                }}
                required
              />
            </label>
            <button type="submit" style={{ alignSelf: "end" }}>Save warning</button>
            <button type="button" style={{ alignSelf: "end" }}
              onClick={() => removeBudget(budget.budgetID)}>
              Remove
            </button>
          </form>
        </article>
      ))}
    </section>
  );
}
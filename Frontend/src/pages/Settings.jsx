import { useState } from 'react';

const defaults = {
  expense: ['Food', 'Transport', 'Shopping', 'Entertainment', 'Bills', 'Health', 'Education', 'Other'],
  income: ['Salary', 'Allowance', 'Gift', 'Refund', 'Other'],
};

export function categoryStorageKey() {
  return 'trackerCategories:' + localStorage.getItem('userId');
}

export function readCategoryPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(categoryStorageKey()));
    if (saved?.added && saved?.removed) return saved;
  } catch {
    // Use the default categories if saved preferences cannot be read.
  }
  return { added: { income: [], expense: [] }, removed: { income: [], expense: [] } };
}

export function categoryOptions(preferences, type, previousNames = []) {
  const names = new Map();
  for (const name of [...defaults[type], ...preferences.added[type], ...previousNames]) {
    const key = name.trim().toLowerCase();
    if (key && !preferences.removed[type].includes(key) && !names.has(key)) {
      names.set(key, name.trim());
    }
  }
  return [...names.values()];
}

export default function Settings({ preferences, onChange, transactions }) {
  const [type, setType] = useState('expense');
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const previousNames = transactions.filter(row => row.transactionType === type).map(row => row.category);
  const categories = categoryOptions(preferences, type, previousNames);

  function addCategory(event) {
    event.preventDefault();
    const clean = name.trim();
    const key = clean.toLowerCase();
    if (!key || categories.some(category => category.toLowerCase() === key)) {
      setMessage('Enter a new category name.');
      return;
    }

    onChange({
      added: { ...preferences.added, [type]: [...preferences.added[type], clean] },
      removed: {
        ...preferences.removed,
        [type]: preferences.removed[type].filter(removed => removed !== key),
      },
    });
    setName('');
    setMessage('Category added.');
  }

  function removeCategory(category) {
    const key = category.toLowerCase();
    onChange({
      added: {
        ...preferences.added,
        [type]: preferences.added[type].filter(name => name.toLowerCase() !== key),
      },
      removed: { ...preferences.removed, [type]: [...preferences.removed[type], key] },
    });
    setMessage('Category removed from suggestions.');
  }

  return (
    <section className="panel">
      <h2>Category settings</h2>
      <p>Manage the categories suggested when you add transactions or budgets. Saved transactions keep their categories.</p>
      <form className="transaction-form" onSubmit={addCategory}>
        <label>
          Type
          <select value={type} onChange={event => { setType(event.target.value); setMessage(''); }}>
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select>
        </label>
        <label>
          Category name
          <input value={name} onChange={event => setName(event.target.value)} maxLength={60} required />
        </label>
        <button className="primary" type="submit">Add category</button>
      </form>

      {message && <p role="status">{message}</p>}
      {categories.length === 0 && <p>No categories for this type.</p>}
      <ul className="settings-categories">
        {categories.map(category => (
          <li key={category}>
            <span>{category}</span>
            <button type="button" aria-label={'Remove ' + category} onClick={() => removeCategory(category)}>
              Remove
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

import { useState } from "react";
import api from "../api/client";

const gbp = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });

export default function Reports({ money = gbp, formatDate }) {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);

  // Sends the chosen date range to the backend and loads the summary preview on screen
  async function generateReport(event) {
    event.preventDefault();
    setError("");
    setReport(null);
    setWorking(true);

    try {
      const { data } = await api.post("/reports/summary", {
        start_date: startDate,
        end_date: endDate,
      });
      setReport(data.report);
    } catch (error) {
      const detail = error.response?.data?.detail;
      setError(typeof detail === "string" ? detail : "Could not generate the report.");
    } finally {
      setWorking(false);
    }
  }

  // Requests the PDF or CSV file as a bloband triggers a browser download using a temporary link
  async function downloadReport(endpoint, filename) {
    setError("");

    try {
      const { data } = await api.post(
        "/reports/export/" + endpoint,
        { start_date: report.start_date, end_date: report.end_date },
        { responseType: "blob" }
      );
      const url = URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      const body = error.response?.data;
      let detail;
      if (body instanceof Blob) {
        try {
          detail = JSON.parse(await body.text()).detail;
        } catch {
          // Some server errors return plain text.
        }
      }
      setError(typeof detail === "string" ? detail : "Could not download the report.");
    }
  }

  return (
    <section className="panel">
      <h2>Financial reports</h2>
      {error && <p className="negative" role="alert">{error}</p>}
      <form className="transaction-form" onSubmit={generateReport}>
        <label>
          Start date
          <input type="date" value={startDate} max={endDate || undefined}
            onChange={event => setStartDate(event.target.value)} required />
        </label>
        <label>
          End date
          <input type="date" value={endDate} min={startDate || undefined}
            onChange={event => setEndDate(event.target.value)} required />
        </label>
        <button className="primary" type="submit" disabled={working}>
          {working ? "Generating..." : "Generate report"}
        </button>
      </form>

      {report && (
        <section className="panel report-preview" style={{ marginTop: "20px" }}>
          <h3>Summary for {formatDate(report.start_date)} to {formatDate(report.end_date)}</h3>
          <p>Transactions: {report.number_of_transactions}</p>
          <p>Income: {money.format(report.total_income)}</p>
          <p>Expenses: {money.format(report.total_expenses)}</p>
          <p>Balance: {money.format(report.balance)}</p>

          <h4>Spending by category</h4>
          {Object.keys(report.category_summary).length === 0 ? (
            <p>No expenses recorded in this period.</p>
          ) : (
            <ul>
              {Object.entries(report.category_summary).map(([category, amount]) => (
                <li key={category}>{category}: {money.format(amount)}</li>
              ))}
            </ul>
          )}

          <p>Downloads use the stored GBP amounts.</p>
          <div className="report-downloads">
            <button type="button" onClick={() => downloadReport("pdf", "budget_report.pdf")}>
              Download PDF
            </button>
            <button type="button" onClick={() => downloadReport("transactions", "transaction_report.csv")}>
              Export transactions CSV
            </button>
            <button type="button" onClick={() => downloadReport("summary", "summary_report.csv")}>
              Export summary CSV
            </button>
          </div>
        </section>
      )}
    </section>
  );
}
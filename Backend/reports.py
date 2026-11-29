import csv
from datetime import datetime
from database import get_transactions


def validate_date_range(start_date, end_date):
    try:
        start = datetime.strptime(start_date, "%Y-%m-%d").date()
        end = datetime.strptime(end_date, "%Y-%m-%d").date()
    except ValueError:
        return False, "Dates must use YYYY-MM-DD format."

    if start > end:
        return False, "Start date cannot be after end date."

    return True, "Date range is valid."

def get_transactions_by_date(user_id, start_date, end_date):
    valid, message = validate_date_range(start_date, end_date)
    if not valid:
        return [], message

    transactions = get_transactions(user_id)
    report_transactions = []

    for transaction in transactions:
        transaction_date = str(transaction.get("date", ""))
        if start_date <= transaction_date <= end_date:
            report_transactions.append(transaction)

    return report_transactions, "Transactions retrieved successfully."

def calculate_report_summary(user_id, start_date, end_date):
    transactions, message = get_transactions_by_date(
        user_id, start_date, end_date
    )

    if message != "Transactions retrieved successfully.":
        return None, message

    total_income = 0
    total_expenses = 0
    category_summary = {}
    monthly_summary = {}

    for transaction in transactions:
        try:
            amount = float(transaction.get("amount", 0))
        except (ValueError, TypeError):
            amount = 0.0
        transaction_type = transaction.get("transactionType", "")
        category = transaction.get("category", "General")

        month = transaction["date"][:7]
        totals = monthly_summary.setdefault(month, {"income": 0, "expense": 0})
        if transaction_type in totals:
            totals[transaction_type] += amount

        if transaction_type == "income":
            total_income += amount
        elif transaction_type == "expense":
            total_expenses += amount
            if category not in category_summary:
                category_summary[category] = 0
            category_summary[category] += amount

    balance = total_income - total_expenses

    summary = {
        "start_date": start_date,
        "end_date": end_date,
        "number_of_transactions": len(transactions),
        "total_income": round(total_income, 2),
        "total_expenses": round(total_expenses, 2),
        "balance": round(balance, 2),
        "monthly_summary": dict(sorted(monthly_summary.items())),
        "category_summary": {
            cat: round(amt, 2)
            for cat, amt in category_summary.items()
        }
    }
    return summary, "Report generated successfully."

def export_transactions_to_csv(
    user_id, start_date, end_date, filename="transaction_report.csv"
):
    transactions, message = get_transactions_by_date(
        user_id, start_date, end_date
    )

    if message != "Transactions retrieved successfully.":
        return False, message

    fieldnames = [
        "transactionID",
        "amount",
        "transactionType",
        "category",
        "date",
        "paymentMethod",
        "notes"
    ]
    
    try:
        with open(
            filename,
            "w",
            newline="",
            encoding="utf-8-sig"
        ) as csv_file:
            writer = csv.DictWriter(
                csv_file,
                fieldnames=fieldnames,
                extrasaction="ignore"
            )
            writer.writeheader()
            for transaction in transactions:
                writer.writerow(dict(transaction))

        return True, f"CSV report exported successfully: {filename}"

    except OSError:
        return False, "Could not create the CSV report."

def export_summary_to_csv(user_id, start_date, end_date, filename="summary_report.csv"):
    summary, message = calculate_report_summary(user_id, start_date, end_date)
    if summary is None:
        return False, message

    try:
        with open(filename, "w", newline="", encoding="utf-8-sig") as csv_file:
            writer = csv.writer(csv_file)
            writer.writerow(["Budget Tracker Report (GBP)"])
            writer.writerow(["Start Date", summary["start_date"]])
            writer.writerow(["End Date", summary["end_date"]])
            writer.writerow(["Number of Transactions", summary["number_of_transactions"]])
            writer.writerow(["Total Income", summary["total_income"]])
            writer.writerow(["Total Expenses", summary["total_expenses"]])
            writer.writerow(["Balance", summary["balance"]])
            writer.writerow([])
            writer.writerow(["Category", "Total Expenses"])
            for category, amount in summary["category_summary"].items():
                writer.writerow([category, amount])
        return True, f"Summary report exported successfully: {filename}"
    except OSError:
        return False, "Could not create the summary report."

def build_report_pdf(summary):
    from io import BytesIO
    from xml.sax.saxutils import escape
    from reportlab.graphics.charts.piecharts import Pie
    from reportlab.graphics.shapes import Drawing, Rect
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    output = BytesIO()
    document = SimpleDocTemplate(output, pagesize=A4, title="Budget report")
    styles = getSampleStyleSheet()
    palette = ["#315c9b", "#007e69", "#b05026", "#6842a1", "#a72c61", "#506726"]

    def table(rows, widths):
        result = Table(rows, colWidths=widths, repeatRows=1, hAlign="LEFT")
        result.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e6edf7")),
            ("TEXTCOLOR", (0, 0), (-1, -1), colors.black),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
            ("LINEBELOW", (0, 0), (-1, -1), 0.3, colors.HexColor("#cad4e0")),
        ]))
        return result

    def bar(amount, maximum, colour):
        drawing = Drawing(100, 10)
        if amount > 0:
            drawing.add(Rect(
                0, 0, 100 * amount / maximum, 8,
                fillColor=colors.HexColor(colour), strokeColor=None,
            ))
        return drawing

    story = [
        Paragraph("Budget report", styles["Title"]),
        Paragraph(f'{summary["start_date"]} to {summary["end_date"]} | GBP', styles["Normal"]),
        Spacer(1, 12),
        table([
            ["Transactions", "Income", "Expenses", "Balance"],
            [
                str(summary["number_of_transactions"]),
                f'{summary["total_income"]:,.2f}',
                f'{summary["total_expenses"]:,.2f}',
                f'{summary["balance"]:,.2f}',
            ],
        ], [110] * 4),
        Paragraph("Spending by category", styles["Heading2"]),
    ]

    categories = sorted(summary["category_summary"].items(), key=lambda item: -item[1])
    if categories:
        pie_data = [amount for _, amount in categories if amount > 0]
        if pie_data:
            drawing = Drawing(170, 150)
            pie = Pie()
            pie.x, pie.y, pie.width, pie.height = 15, 5, 140, 140
            pie.data = pie_data
            pie.innerRadiusFraction = 0.55
            drawing.add(pie)

        rows = [["", "Category", "Amount (GBP)", "Share"]]
        total = summary["total_expenses"]
        for index, (name, amount) in enumerate(categories):
            colour = palette[index % len(palette)]
            if pie_data and amount > 0:
                pie.slices[index].fillColor = colors.HexColor(colour)
            swatch = Drawing(10, 10)
            swatch.add(Rect(0, 0, 9, 9, fillColor=colors.HexColor(colour), strokeColor=None))
            rows.append([
                swatch, Paragraph(escape(name), styles["Normal"]),
                f"{amount:,.2f}", f"{amount / total:.1%}" if total else "0%",
            ])

        if pie_data:
            story.append(drawing)
        story.append(table(rows, [24, 236, 100, 80]))
    else:
        story.append(Paragraph("No expenses in this period.", styles["Normal"]))

    story.append(Paragraph("Monthly income and expenses", styles["Heading2"]))
    months = summary["monthly_summary"]
    if months:
        maximum = max(1, *(amount for totals in months.values() for amount in totals.values()))
        rows = [["Month", "Income (GBP)", "", "Expenses (GBP)", ""]]
        for month, totals in months.items():
            rows.append([
                month, f'{totals["income"]:,.2f}', bar(totals["income"], maximum, palette[0]),
                f'{totals["expense"]:,.2f}', bar(totals["expense"], maximum, palette[2]),
            ])
        story.append(table(rows, [60, 76, 112, 80, 112]))
    else:
        story.append(Paragraph("No transactions in this period.", styles["Normal"]))

    document.build(story)
    return output.getvalue()

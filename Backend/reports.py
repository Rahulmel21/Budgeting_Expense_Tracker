import csv
from datetime import datetime
from io import BytesIO
from xml.sax.saxutils import escape

from reportlab.graphics.charts.piecharts import Pie
from reportlab.graphics.shapes import Drawing, Rect
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from database import get_transactions


def validate_date_range(start_date, end_date):
    # Checks that both dates follow YYYY-MM-DD and the start date is not after the end date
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

    # Uses inclusive comparisons so transactions on the exact start or end date are included
    for transaction in transactions:
        transaction_date = str(transaction.get("date", ""))
        if start_date <= transaction_date <= end_date:
            report_transactions.append(transaction)

    return report_transactions, "Transactions retrieved successfully."


def calculate_report_summary(user_id, start_date, end_date):
    # Calculates overall totals, monthly totals, and category spending for the selected date range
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

        # Groups income and expenses by YYYY-MM month for the monthly comparison table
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
        # Uses utf-8-sig so Excel opens the CSV with pound signs and special characters intact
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
    # Writes the calculated totals and category breakdown into a clean CSV summary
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


def _category_amount(item):
    return item[1]


# Creates a ReportLab table with a shaded header row and light horizontal dividers
def _create_styled_table(rows, col_widths):
    table = Table(rows, colWidths=col_widths, repeatRows=1, hAlign="LEFT")
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e6edf7")),
        ("TEXTCOLOR", (0, 0), (-1, -1), colors.black),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ("LINEBELOW", (0, 0), (-1, -1), 0.3, colors.HexColor("#cad4e0")),
    ]))
    return table


# Draws a horizontal bar scaled against the largest monthly value so months can be compared visually
def _create_bar(amount, max_amount, hex_colour):
    drawing = Drawing(100, 10)
    if amount > 0:
        bar_width = 100 * amount / max_amount
        bar_rect = Rect(
            0, 0, bar_width, 8,
            fillColor=colors.HexColor(hex_colour),
            strokeColor=None,
        )
        drawing.add(bar_rect)
    return drawing


def build_report_pdf(summary):
    # Builds the PDF in memory using BytesIO so it can be downloaded directly without saving a file on disk
    pdf_buffer = BytesIO()
    document = SimpleDocTemplate(pdf_buffer, pagesize=A4, title="Budget report")
    styles = getSampleStyleSheet()
    palette = ["#315c9b", "#007e69", "#b05026", "#6842a1", "#a72c61", "#506726"]

    # Adds the heading, selected date range, and main summary totals table
    story = [
        Paragraph("Budget report", styles["Title"]),
        Paragraph(f'{summary["start_date"]} to {summary["end_date"]} | GBP', styles["Normal"]),
        Spacer(1, 12),
        _create_styled_table([
            ["Transactions", "Income", "Expenses", "Balance"],
            [
                str(summary["number_of_transactions"]),
                f'{summary["total_income"]:,.2f}',
                f'{summary["total_expenses"]:,.2f}',
                f'{summary["balance"]:,.2f}',
            ],
        ], [110, 110, 110, 110]),
        Paragraph("Spending by category", styles["Heading2"]),
    ]

    # Sorts categories from highest spending to lowest so the biggest costs appear first
    categories = sorted(
        summary["category_summary"].items(),
        key=_category_amount,
        reverse=True,
    )

    if categories:
        pie_data = []
        for _, amount in categories:
            if amount > 0:
                pie_data.append(amount)

        # Draws a doughnut chart showing each category's share of total spending
        chart_drawing = None
        pie_chart = None
        if pie_data:
            chart_drawing = Drawing(170, 150)
            pie_chart = Pie()
            pie_chart.x = 15
            pie_chart.y = 5
            pie_chart.width = 140
            pie_chart.height = 140
            pie_chart.data = pie_data
            pie_chart.innerRadiusFraction = 0.55
            chart_drawing.add(pie_chart)

        category_rows = [["", "Category", "Amount (GBP)", "Share"]]
        total_expenses = summary["total_expenses"]

        for index, (name, amount) in enumerate(categories):
            colour = palette[index % len(palette)]
            if pie_chart is not None and amount > 0:
                pie_chart.slices[index].fillColor = colors.HexColor(colour)

            # Adds a small coloured square next to each category to act as a chart legend
            swatch = Drawing(10, 10)
            swatch.add(Rect(0, 0, 9, 9, fillColor=colors.HexColor(colour), strokeColor=None))

            if total_expenses:
                share_text = f"{amount / total_expenses:.1%}"
            else:
                share_text = "0%"

            # Escapes special characters like & or < so ReportLab does not crash when parsing the text
            category_rows.append([
                swatch,
                Paragraph(escape(name), styles["Normal"]),
                f"{amount:,.2f}",
                share_text,
            ])

        if chart_drawing is not None:
            story.append(chart_drawing)
        story.append(_create_styled_table(category_rows, [24, 236, 100, 80]))
    else:
        story.append(Paragraph("No expenses in this period.", styles["Normal"]))

    # Builds the monthly income and expenses breakdown table with scaled visual bars
    story.append(Paragraph("Monthly income and expenses", styles["Heading2"]))
    months = summary["monthly_summary"]

    if months:
        # Finds the highest monthly figure so all horizontal bars scale relative to it
        max_monthly = 1
        for totals in months.values():
            if totals["income"] > max_monthly:
                max_monthly = totals["income"]
            if totals["expense"] > max_monthly:
                max_monthly = totals["expense"]

        monthly_rows = [["Month", "Income (GBP)", "", "Expenses (GBP)", ""]]
        for month, totals in months.items():
            monthly_rows.append([
                month,
                f'{totals["income"]:,.2f}',
                _create_bar(totals["income"], max_monthly, palette[0]),
                f'{totals["expense"]:,.2f}',
                _create_bar(totals["expense"], max_monthly, palette[2]),
            ])
        story.append(_create_styled_table(monthly_rows, [60, 76, 112, 80, 112]))
    else:
        story.append(Paragraph("No transactions in this period.", styles["Normal"]))

    document.build(story)
    return pdf_buffer.getvalue()
import json
import os
from decimal import Decimal, ROUND_HALF_UP
from math import isfinite
from threading import Lock
from time import time
from typing import Literal, Optional
from urllib.parse import urlencode
from urllib.request import urlopen

from fastapi import BackgroundTasks, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel

from authentication import login_user, register_user
from budgeting import check_budget_status, create_budget, edit_budget, remove_budget, view_budgets
from database import get_balance, get_total_expenses, get_total_income, init_db
from reports import (
    build_report_pdf,
    calculate_report_summary,
    export_summary_to_csv,
    export_transactions_to_csv,
)
from transaction import create_transaction, remove_transaction, view_transactions

app = FastAPI()


# Creates the SQLite database tables when the FastAPI server starts up
@app.on_event("startup")
def prepare_database():
    init_db()


# Allows the React frontend to send requests to this backend server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Pydantic models check that incoming JSON data from the frontend has the right fields and types
class RegisterRequest(BaseModel):
    username: str
    password: str
    email: str


class LoginRequest(BaseModel):
    username: str
    password: str


class TransactionRequest(BaseModel):
    amount: float
    currency: Literal["GBP", "USD", "EUR", "CHF"] = "GBP"
    transaction_type: str
    category: str
    date: str
    payment_method: str
    notes: Optional[str] = ""


class BudgetRequest(BaseModel):
    category: str
    budget_limit: float
    warning_threshold: int = 80


class ReportRequest(BaseModel):
    start_date: str
    end_date: str


# Reads the user ID from the Bearer token header so each user only sees their own data
def get_current_user_id(authorization: Optional[str] = Header(None)) -> int:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    token = authorization.split(" ")[1]
    try:
        return int(token)
    except ValueError:
        raise HTTPException(status_code=401, detail="Invalid token")


@app.post("/register")
def api_register(data: RegisterRequest):
    success, msg = register_user(data.username, data.password, data.email)
    if not success:
        raise HTTPException(status_code=400, detail=msg)
    return {"message": msg}


@app.post("/login")
def api_login(data: LoginRequest):
    success, result = login_user(data.username, data.password)
    if not success:
        raise HTTPException(status_code=401, detail=result)
    return {"access_token": str(result), "user_id": result}


@app.get("/dashboard")
def api_dashboard(authorization: Optional[str] = Header(None)):
    user_id = get_current_user_id(authorization)
    return {
        "total_income": get_total_income(user_id),
        "total_expenses": get_total_expenses(user_id),
        "balance": get_balance(user_id),
    }


@app.get("/transactions")
def api_get_transactions(authorization: Optional[str] = Header(None)):
    user_id = get_current_user_id(authorization)
    return view_transactions(user_id)


# Keeps fetched exchange rates in memory and uses a lock so two requests cannot fetch at the same time
rate_lock = Lock()
cached_rates = None
next_rate_attempt = 0


def get_exchange_rates():
    global cached_rates, next_rate_attempt

    with rate_lock:
        now = time()

        # Only requests new rates from Open Exchange Rates once the cooldown timer runs out
        if now >= next_rate_attempt:
            app_id = os.getenv("OPEN_EXCHANGE_RATES_APP_ID", "").strip()

            if app_id:
                query = urlencode({
                    "app_id": app_id,
                    "symbols": "GBP,EUR,CHF",
                })

                try:
                    url = "https://openexchangerates.org/api/latest.json?" + query
                    with urlopen(url, timeout=5) as response:
                        result = json.load(response)

                    usd_rates = {
                        "USD": 1.0,
                        "GBP": float(result["rates"]["GBP"]),
                        "EUR": float(result["rates"]["EUR"]),
                        "CHF": float(result["rates"]["CHF"]),
                    }

                    # Checks that the returned rates are valid positive numbers based on USD
                    if result["base"] != "USD" or not all(
                        isfinite(rate) and rate > 0 for rate in usd_rates.values()
                    ):
                        raise ValueError("Invalid exchange rates")

                    # The free API uses USD as its base, so divide by the GBP rate to get GBP = 1.0
                    gbp_rates = {}
                    for code, rate in usd_rates.items():
                        gbp_rates[code] = rate / usd_rates["GBP"]

                    cached_rates = {
                        "timestamp": int(result["timestamp"]),
                        "rates": gbp_rates,
                    }
                    # Saves the rates for 1 hour (3600 seconds) so we do not waste free API calls
                    next_rate_attempt = now + 3600
                except (OSError, ValueError, KeyError, TypeError):
                    # Waits 2 minutes (120 seconds) before trying again if the request fails
                    next_rate_attempt = now + 120

        if cached_rates is None:
            raise HTTPException(
                status_code=503,
                detail="Exchange rates are unavailable.",
            )

        # Flags the rates as stale if they are more than 2 hours (7200 seconds) old
        return {
            **cached_rates,
            "stale": now - cached_rates["timestamp"] > 7200,
        }


@app.get("/exchange-rates")
def api_exchange_rates(authorization: Optional[str] = Header(None)):
    get_current_user_id(authorization)
    return get_exchange_rates()


@app.post("/transactions")
def api_add_transaction(
    data: TransactionRequest,
    authorization: Optional[str] = Header(None),
):
    user_id = get_current_user_id(authorization)

    if not isfinite(data.amount) or data.amount <= 0:
        raise HTTPException(status_code=400, detail="Amount must be greater than zero.")

    pounds = data.amount

    # Converts foreign currency amounts into GBP using Decimal to avoid floating-point rounding errors
    if data.currency != "GBP":
        quote = get_exchange_rates()

        if quote["stale"]:
            raise HTTPException(
                status_code=503,
                detail="A current rate is needed to save this transaction.",
            )

        rate = Decimal(str(quote["rates"][data.currency]))
        converted = (Decimal(str(data.amount)) / rate).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        pounds = float(converted)

    success, message = create_transaction(
        user_id, pounds, data.transaction_type, data.category,
        data.date, data.payment_method, data.notes,
        currency=data.currency, original_amount=data.amount,
    )

    if not success:
        raise HTTPException(status_code=400, detail=message)

    return {"message": message}


@app.delete("/transactions/{transaction_id}")
def api_delete_transaction(transaction_id: int, authorization: Optional[str] = Header(None)):
    user_id = get_current_user_id(authorization)
    success, msg = remove_transaction(transaction_id, user_id)
    if not success:
        raise HTTPException(status_code=404, detail=msg)
    return {"message": msg}


@app.get("/budgets")
def api_get_budgets(authorization: Optional[str] = Header(None)):
    user_id = get_current_user_id(authorization)
    return view_budgets(user_id)


@app.post("/budgets")
def api_add_budget(data: BudgetRequest, authorization: Optional[str] = Header(None)):
    user_id = get_current_user_id(authorization)
    success, msg = create_budget(user_id, data.category, data.budget_limit, data.warning_threshold)
    if not success:
        raise HTTPException(status_code=400, detail=msg)
    return {"message": msg}


@app.put("/budgets/{budget_id}")
def api_edit_budget(
    budget_id: int,
    data: BudgetRequest,
    authorization: Optional[str] = Header(None),
):
    user_id = get_current_user_id(authorization)
    success, message = edit_budget(
        budget_id, user_id, data.budget_limit, data.warning_threshold
    )

    if not success:
        status_code = 404 if message == "Budget not found." else 400
        raise HTTPException(status_code=status_code, detail=message)

    return {"message": message}


@app.get("/budgets/{budget_id}/status")
def api_budget_status(budget_id: int, authorization: Optional[str] = Header(None)):
    user_id = get_current_user_id(authorization)
    status, msg = check_budget_status(user_id, budget_id)
    if status is None:
        raise HTTPException(status_code=404, detail=msg)
    return {"budget_status": status, "message": msg}


@app.delete("/budgets/{budget_id}")
def api_delete_budget(budget_id: int, authorization: Optional[str] = Header(None)):
    user_id = get_current_user_id(authorization)
    success, msg = remove_budget(budget_id, user_id)
    if not success:
        raise HTTPException(status_code=404, detail=msg)
    return {"message": msg}


@app.post("/reports/summary")
def api_report_summary(data: ReportRequest, authorization: Optional[str] = Header(None)):
    user_id = get_current_user_id(authorization)
    summary, msg = calculate_report_summary(user_id, data.start_date, data.end_date)
    if summary is None:
        raise HTTPException(status_code=400, detail=msg)
    return {"report": summary, "message": msg}


@app.post("/reports/export/transactions")
def api_export_transactions(
    data: ReportRequest,
    background_tasks: BackgroundTasks,
    authorization: Optional[str] = Header(None),
):
    user_id = get_current_user_id(authorization)
    filename = f"transactions_{user_id}.csv"
    success, msg = export_transactions_to_csv(user_id, data.start_date, data.end_date, filename)
    if not success:
        raise HTTPException(status_code=400, detail=msg)
    # Deletes the temporary CSV file once the download finishes so old files do not build up
    background_tasks.add_task(os.remove, filename)
    return FileResponse(filename, media_type="text/csv", filename="transaction_report.csv")


@app.post("/reports/export/summary")
def api_export_summary(
    data: ReportRequest,
    background_tasks: BackgroundTasks,
    authorization: Optional[str] = Header(None),
):
    user_id = get_current_user_id(authorization)
    filename = f"summary_{user_id}.csv"
    success, msg = export_summary_to_csv(user_id, data.start_date, data.end_date, filename)
    if not success:
        raise HTTPException(status_code=400, detail=msg)
    # Deletes the temporary CSV file once the download finishes so old files do not build up
    background_tasks.add_task(os.remove, filename)
    return FileResponse(filename, media_type="text/csv", filename="summary_report.csv")


@app.post("/reports/export/pdf")
def api_export_pdf(data: ReportRequest, authorization: Optional[str] = Header(None)):
    user_id = get_current_user_id(authorization)
    summary, message = calculate_report_summary(user_id, data.start_date, data.end_date)
    if summary is None:
        raise HTTPException(status_code=400, detail=message)

    # Sends the generated PDF bytes straight back to the browser as a downloadable file
    return Response(
        content=build_report_pdf(summary),
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="budget_report.pdf"'},
    )
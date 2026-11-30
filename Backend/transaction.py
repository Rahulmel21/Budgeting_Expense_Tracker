# transaction.py

from database import add_transaction
from database import get_transactions
from database import get_transaction
from database import update_transaction
from database import delete_transaction
from database import search_transactions


def validate_transaction(amount, transaction_type, category, date, payment_method, notes=""):
    # Rejects zero or negative values so dashboard totals and budgets stay accurate
    if amount <= 0:
        return False, "Amount must be greater than zero."

    if transaction_type not in ["income", "expense"]:
        return False, "Type must be income or expense."

    # Strips whitespace so spaces alone cannot count as a valid field
    if category.strip() == "":
        return False, "Category cannot be empty."

    if date.strip() == "":
        return False, "Date cannot be empty."

    if payment_method.strip() == "":
        return False, "Payment method cannot be empty."

    return True, "Transaction is valid."


def create_transaction(
    user_id, amount, transaction_type, category, date, payment_method,
    notes="", *, currency="GBP", original_amount=None,
):
    # Checks the transaction details first before saving anything to the database
    valid, message = validate_transaction(
        amount, transaction_type, category, date, payment_method, notes
    )

    if not valid:
        return False, message

    # Saves both the GBP amount and the original currency details in the database
    transaction_id = add_transaction(
        user_id, amount, transaction_type, category, date,
        payment_method, notes, currency, original_amount,
    )

    if transaction_id is None:
        return False, "Could not add transaction."

    return True, "Transaction added successfully."


def view_transactions(user_id):
    return get_transactions(user_id)


def view_transaction(transaction_id, user_id):
    return get_transaction(transaction_id, user_id)


def edit_transaction(transaction_id, user_id,
                     amount, transaction_type,
                     category, date, payment_method, notes=""):
    # Runs the same validation checks on the edited details before updating the record
    valid, message = validate_transaction(
        amount, transaction_type, category,
        date, payment_method, notes
    )

    if not valid:
        return False, message

    result = update_transaction(
        transaction_id, user_id, amount,
        transaction_type, category, date,
        payment_method, notes
    )

    if result:
        return True, "Transaction updated successfully."

    return False, "Transaction not found or update failed."


def remove_transaction(transaction_id, user_id):
    # Passes user_id as well so a user can only delete their own transactions
    result = delete_transaction(transaction_id, user_id)

    if result:
        return True, "Transaction deleted successfully."

    return False, "Transaction not found or deletion failed."


def search_user_transactions(user_id, keyword):
    if keyword.strip() == "":
        return [], "Please enter a search keyword."

    results = search_transactions(user_id, keyword)

    return results, "Search completed successfully."


def filter_transactions(user_id,
                        transaction_type=None,
                        category=None,
                        start_date=None,
                        end_date=None):
    transactions = get_transactions(user_id)
    filtered_transactions = []

    # Loops through the user's transactions and skips any that do not match the selected filters
    for transaction in transactions:
        if transaction_type is not None:
            if transaction["transactionType"] != transaction_type:
                continue

        if category is not None:
            if transaction["category"] != category:
                continue

        # Inclusive date checks so transactions on the exact start or end date are kept
        if start_date is not None:
            if transaction["date"] < start_date:
                continue

        if end_date is not None:
            if transaction["date"] > end_date:
                continue

        filtered_transactions.append(transaction)

    return filtered_transactions
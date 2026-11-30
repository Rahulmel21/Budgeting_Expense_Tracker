import hashlib
import secrets
from database import add_user, get_user_by_id, get_user_by_username


def hash_password(password):
    # Creates a random salt so two users with the same password still get different hashes
    salt = secrets.token_bytes(16)
    pwd_bytes = password.encode("utf-8")
    # Runs SHA-256 100,000 times to turn the password into a secure hash
    derived_key = hashlib.pbkdf2_hmac("sha256", pwd_bytes, salt, 100000)
    # Saves the salt and hash together separated by $ so we can check the password later
    return f"{salt.hex()}${derived_key.hex()}"


def check_password(password, stored_password):
    try:
        # Splits the saved string back into the original salt and hash
        salt_hex, target_hash = stored_password.split("$")
        salt = bytes.fromhex(salt_hex)
        pwd_bytes = password.encode("utf-8")
        # Hashes the entered password using the same salt to see if it matches
        computed_hash = hashlib.pbkdf2_hmac("sha256", pwd_bytes, salt, 100000).hex()
        return secrets.compare_digest(computed_hash, target_hash)
    except (ValueError, AttributeError):
        return False


def validate_registration(username, password, email):
    # Strips extra spaces and checks that all required fields are filled in properly
    clean_username = username.strip()
    clean_email = email.strip()

    if not clean_username:
        return False, "Username cannot be empty."
    if not password:
        return False, "Password cannot be empty."
    if not clean_email:
        return False, "Email cannot be empty."
    if len(password) < 8:
        return False, "Password must contain at least 8 characters."

    # Checks the database so two accounts cannot use the same username
    if get_user_by_username(clean_username) is not None:
        return False, "Username already exists."

    return True, "Registration details are valid."


def register_user(username, password, email):
    # Validates the details first, then stores the hashed password instead of plain text
    is_valid, msg = validate_registration(username, password, email)
    if not is_valid:
        return False, msg

    hashed_pwd = hash_password(password)
    user_id = add_user(username.strip(), hashed_pwd, email.strip())

    if user_id:
        return True, "Registration successful."
    return False, "Registration failed."


def login_user(username, password):
    # Looks up the user in the database and checks their password against the stored hash
    user_record = get_user_by_username(username.strip())
    if not user_record:
        return False, "Username does not exist."

    if not check_password(password, user_record.get("passwordHash", "")):
        return False, "Incorrect password."

    return True, user_record.get("userID")


def get_logged_in_user(user_id):
    return get_user_by_id(user_id)


def logout_user():
    return True
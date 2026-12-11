from config.settings import ADMIN_BOOTSTRAP_EMAIL
from src.models import SessionLocal, User
from src.utils.logger import log, log_warn


def bootstrap_admin(email: str = None) -> bool:
    """Make `email` (default ADMIN_BOOTSTRAP_EMAIL) an admin when no admin exists yet.
    After that, admins are managed from /admin → Access. Returns True if a user was promoted."""
    email = (email if email is not None else ADMIN_BOOTSTRAP_EMAIL or "").strip().lower()
    if not email:
        return False
    session = SessionLocal()
    try:
        if session.query(User).filter(User.is_admin.is_(True)).first():
            return False
        user = session.query(User).filter(User.email.ilike(email)).first()
        if not user:
            log_warn(f"ADMIN_BOOTSTRAP_EMAIL is set but no user has that email; register first")
            return False
        user.is_admin = True
        session.commit()
        log(f"🔑 Bootstrapped admin: user id {user.id}")
        return True
    finally:
        session.close()

"""Grant (or revoke with --revoke) admin rights to an existing user by email.

    uv run python make_admin.py you@example.com
"""
import argparse

from src.models import SessionLocal, User, ensure_columns


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("email")
    ap.add_argument("--revoke", action="store_true")
    args = ap.parse_args()

    ensure_columns()
    session = SessionLocal()
    try:
        user = session.query(User).filter(User.email.ilike(args.email.strip())).first()
        if not user:
            raise SystemExit(f"No user with email {args.email}. Register in the app first.")
        user.is_admin = not args.revoke
        session.commit()
        print(f"{user.username}: is_admin = {user.is_admin}")
    finally:
        session.close()


if __name__ == "__main__":
    main()

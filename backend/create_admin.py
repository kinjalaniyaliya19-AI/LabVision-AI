from getpass import getpass
from pathlib import Path

from auth import create_initial_admin, initialize_auth_tables

DB_PATH = Path(__file__).resolve().parent / 'data' / 'labcare.db'


def main():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    initialize_auth_tables(str(DB_PATH))
    print('Radoss Nexus - Create First Admin Account')
    username = input('Admin username: ').strip()
    full_name = input('Admin full name: ').strip() or username
    password = getpass('Admin password (minimum 12 characters): ')
    confirm = getpass('Confirm password: ')
    if password != confirm:
        raise SystemExit('Passwords do not match. No account was created.')
    try:
        create_initial_admin(str(DB_PATH), username, password, full_name)
    except Exception as exc:
        raise SystemExit(f'Could not create admin: {exc}')
    print('Admin account created successfully. Keep these credentials private.')


if __name__ == '__main__':
    main()

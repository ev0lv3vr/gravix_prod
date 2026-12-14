"""Preview or apply only the Gravix staging Supabase Auth templates."""
import argparse
import getpass
import http.client
import json
import os
from pathlib import Path
import sys

PROJECT = 'bxxgvunrncrrnjhvthjm'
SITE = 'https://gravix-prod-git-codex-gravix-9b9b97-evguenis-projects-81321ce2.vercel.app'
HERE = Path(__file__).resolve().parent


def templates():
    subjects = json.loads((HERE / 'subjects.json').read_text(encoding='utf8'))
    result = {}
    for key in ('confirmation', 'magic_link', 'recovery'):
        html = (HERE / (key + '.html')).read_text(encoding='utf8')
        if not all(part in html for part in ('{{ .SiteURL }}/auth/confirm#', '{{ .TokenHash }}', '{{ .Token }}')):
            raise ValueError('Incomplete template')
        result['mailer_subjects_' + key] = subjects[key]
        result['mailer_templates_' + key + '_content'] = html
    return result


def api(token, changes=None):
    conn = http.client.HTTPSConnection('api.supabase.com', timeout=25)
    try:
        headers = {'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json'}
        body = None if changes is None else json.dumps(changes)
        conn.request('GET' if body is None else 'PATCH', '/v1/projects/' + PROJECT + '/config/auth',
                     body=body, headers=headers)
        reply = conn.getresponse()
        if reply.status not in (200, 204):
            raise RuntimeError('Supabase configuration request failed with HTTP ' + str(reply.status))
        return json.loads(reply.read()) if changes is None else None
    finally:
        conn.close()


def check_site(settings):
    if settings.get('site_url') != SITE:
        raise RuntimeError('The staging Site URL changed. Review template links before applying.')
    conn = http.client.HTTPSConnection(SITE.split('//')[1], timeout=20)
    try:
        conn.request('GET', '/auth/confirm')
        reply = conn.getresponse()
        if reply.status != 200 or b'Confirm your email' not in reply.read():
            raise RuntimeError('The staging confirmation page is unavailable.')
    finally:
        conn.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true', help='Install only on Gravix staging')
    parser.add_argument('--sender-name', action='store_true', help='Set the display name when custom SMTP is configured')
    options = parser.parse_args()
    updates = templates()
    print('Target project', PROJECT)
    for key, value in updates.items():
        if key.startswith('mailer_subjects_'):
            print(value)
    if not options.apply:
        print('Offline preview. No network requests or settings changes.')
        return
    token = os.environ.get('SUPABASE_ACCESS_TOKEN')
    if not token and not sys.stdin.isatty():
        raise RuntimeError('Use a terminal with a private prompt or a secure SUPABASE_ACCESS_TOKEN binding.')
    if not token:
        token = getpass.getpass('Supabase management token (hidden) ').strip()
    if not token:
        raise RuntimeError('A Supabase management token is required.')
    current = api(token)
    check_site(current)
    if options.sender_name:
        if not current.get('smtp_host') or not current.get('smtp_admin_email'):
            raise RuntimeError('Configure a verified custom SMTP sender before using --sender-name.')
        updates['smtp_sender_name'] = 'Gravix'
    changes = {k: v for k, v in updates.items() if current.get(k) != v}
    if changes:
        api(token, changes)
    saved = api(token)
    for key, expected in updates.items():
        if saved.get(key) != expected:
            raise RuntimeError('Read-back did not match for ' + key)
    print('Verified all three Gravix templates and subject lines. No email was sent.')
    if saved.get('smtp_host') and saved.get('smtp_sender_name') == 'Gravix':
        print('Custom SMTP with Gravix sender name is configured. Delivery is untested.')
    else:
        print('The Gravix sender still needs a custom SMTP configuration.')


if __name__ == '__main__':
    try:
        main()
    except (OSError, RuntimeError, ValueError, http.client.HTTPException) as exc:
        sys.exit(str(exc) if isinstance(exc, RuntimeError) else 'Configuration check failed. No credentials were logged.')

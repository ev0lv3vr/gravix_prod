# Gravix sign-in emails

Use these files for the isolated [Gravix staging project](https://supabase.com/dashboard/project/bxxgvunrncrrnjhvthjm). The helper targets that project only. It does not send mail, edit redirect rules, change SMTP credentials or modify production.

## Apply the templates

The staging branch must serve the new `/auth/confirm` page first. The [Site URL](https://supabase.com/dashboard/project/bxxgvunrncrrnjhvthjm/auth/url-configuration) should be the base address of the stable Gravix branch preview without a trailing slash.

On a trusted machine, run `python3 configure.py` in this directory to see the subjects offline. Run `python3 configure.py --apply` to install and verify the three templates. The script asks for a [Supabase management token](https://supabase.com/dashboard/account/tokens) using a hidden prompt. It also accepts an existing secure SUPABASE_ACCESS_TOKEN binding. Use a short-lived token. Never send a token, password, one-time code or sign-in URL in chat.

For manual setup, open [Auth email templates](https://supabase.com/dashboard/project/bxxgvunrncrrnjhvthjm/auth/templates). Select each message, set its subject, paste the corresponding HTML source and save. Keep the template expressions intact.

| Supabase template | Subject | HTML file |
| --- | --- | --- |
| Magic Link | Sign in to Gravix | magic_link.html |
| Confirm signup | Confirm your Gravix account | confirmation.html |
| Reset password | Reset your Gravix password | recovery.html |

## Sender

The default email service uses the Supabase sender. In [SMTP settings](https://supabase.com/dashboard/project/bxxgvunrncrrnjhvthjm/auth/smtp), use a dedicated, authenticated mail provider with a verified Gravix sending domain. Set sender name **Gravix** and use an address approved by that provider. Check SPF, DKIM and DMARC. Disable click tracking and URL rewriting for authentication mail. Keep credentials in the provider settings. If custom SMTP is already configured, `python3 configure.py --apply --sender-name` also sets the display name.

## How to verify

1. With an authorized test mailbox, request one sign-in email from History. Confirm its subject, From name and domain. The email should offer a Gravix button and a numeric code.
2. Open the link in a separate browser. Before the confirmation button is pressed, there should be no session. Press **Continue to Gravix**. Confirm History opens. Reload and verify the session persists. Reusing the email should not create a new session.
3. With a separate authorized test, keep the original tab open and enter the one-time code instead of opening the link. Confirm a draft resumes once. Test signup and password recovery separately.
4. For older default emails that open in a different browser, copy the code from the Gravix window back into the tab that requested the email. It only works with that browser’s original verifier. Do not forward the code.

Only the specific test user should be able to see private history. Staging simulations use fictional addresses and do not prove delivery. If reverting the frontend, first restore the previous provider templates and allow outstanding links to expire.

# Security Policy

## Supported Versions

Fixes land on `main` and go out in the next release. Only the latest release is supported with security updates.

## Reporting a Vulnerability

Please do not open a public issue for security vulnerabilities.

Report vulnerabilities privately through GitHub's [Report a vulnerability](https://github.com/0xiswatching/kotako/security/advisories/new) form. Include what is affected, how to reproduce it, and what an attacker could do with it. You'll receive a response as soon as possible, and the report will be handled through a private advisory until a fix is released.

In scope: the Worker and its Durable Object, the gift form and everything it checks, the admin page, what Kotako reads on the web, and Kotako's account on X: the sign-in, what Kotako posts and what is written to Kotako there. That includes any way of getting something a visitor wrote, a page said or someone posted to Kotako's mind or in front of other visitors without being checked first, and any way of having Kotako post something it did not write. Issues in Cloudflare or Anthropic themselves should be reported to them.

## If a Secret Leaks

If you run a Kotako of your own and one of its secrets gets out:

- **The key for Claude's API:** revoke it in the Claude Console, then set a new one with `wrangler secret put ANTHROPIC_API_KEY`.
- **The admin secret:** set a new one with `wrangler secret put ADMIN_SECRET`. The old one stops working as soon as the new one is deployed.
- **The Turnstile secret key:** rotate it in Cloudflare's dashboard, then set the new one with `wrangler secret put TURNSTILE_SECRET_KEY`.
- **The alert webhook's address:** whoever has it can post to where word of trouble goes. Delete the webhook where it was made and make a new one, then set its address with `wrangler secret put ALERT_WEBHOOK_URL`.
- **The X app's Client Secret:** make a new one for the app in X's developer console, then set it with `wrangler secret put X_CLIENT_SECRET`. By itself it cannot post as Kotako, which takes the tokens too. Those never leave the Durable Object's storage, and signing Kotako out on the admin page and in again replaces them.

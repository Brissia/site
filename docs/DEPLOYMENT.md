# Deployment

Everything below fits in free tiers. The only cost in the whole setup is the domain name.

## 1. GitHub

```bash
git remote add origin git@github.com:<your-user>/brissiabenavente.git
git push -u origin main
git push -u origin development
```

## 2. Vercel

1. vercel.com, "Add New Project", import the repository. Framework is detected as Next.js; no settings to change.
2. Add the environment variables from `.env.example` (at least `NEXT_PUBLIC_SITE_URL`, set to the Vercel URL for now).
3. Deploy. `main` is production; every other branch and pull request gets its own preview URL.

## 3. Domain

Buy `brissiabenavente.com` at any registrar (Cloudflare Registrar and Porkbun sell at or near cost). In Vercel: Project, Settings, Domains, add the domain and copy the DNS records it shows into the registrar. Then update `NEXT_PUBLIC_SITE_URL` and redeploy so canonical URLs, sitemap and RSS use the new address.

Nothing in the code depends on Vercel. It is a standard Next.js app and runs on Netlify, Cloudflare or any Node host.

## 4. Newsletter

The newsletter runs on Kit (form "Newsletter site", id 10251338). Both the footer form and the popup post straight to Kit through a hidden iframe, so there is no backend and the visitor never leaves the page. New subscribers land in that form in Kit, which sends its confirmation email.

- The endpoint lives in `src/data/site.ts` (`newsletterAction`). To use another form, set `NEXT_PUBLIC_NEWSLETTER_ACTION=https://app.kit.com/forms/<form id>/subscriptions` in Vercel.
- **Popup** (`src/components/newsletter-popup.tsx`): appears after 60 seconds of reading, counted across pages in the same visit and only while the tab is visible. It is a card in the corner (a bottom sheet on mobile), not a modal: it does not block the page or take focus, and closes with Esc. After "close" it stays quiet for 30 days in that browser; after subscribing, it never shows again. `DELAY_SECONDS` and `QUIET_DAYS` at the top of the file change both.
- Texts in both languages: `footer` and `popup` in `src/i18n/dictionaries.ts`.

## 5. Analytics and short links

The site measures itself. No cookies, nothing stored in the visitor's browser, no address saved. Code: `src/lib/metrics/`, `src/components/analytics.tsx`, `src/app/l/`, `src/app/panel/`.

**Setup, once**

1. Vercel, project `site`, Storage, create a **Neon** Postgres database (free plan) and connect it to the project. This adds `DATABASE_URL`. The tables are created on first use.
2. Vercel, Settings, Environment Variables: add `PANEL_PASSWORD`, at least 12 characters.
3. Redeploy, then open `/panel`.

**Use**

- `/panel/links` creates one short link per channel for each piece: `/l/growth-li` for LinkedIn, `/l/growth-ig` for Instagram. Share each one only in its channel.
- `/l/linkedin`, `/l/instagram` and `/l/newsletter` are permanent links to the homepage, for the profile or bio. They need no setup.
- `/panel` compares channels: visits, share, clicks, reading time, scroll depth and main country. LinkedIn, Instagram, Directo and Newsletter are always listed (`mainChannels`).
- `/panel/audiencia` shows who reads: country, city, browser language, device and what each country reads, for everyone or for one channel.

**How it counts**

- A **visit** is one person on one day. The anonymous code changes at midnight UTC, so the same person on two days is two visits.
- The channel comes from the short link; without one, from the referring site. With neither, the visit is Directo. Later pages and actions that day keep the channel that brought the person.
- A subscription is counted when the form is sent. Kit's own number, after confirmation, can be lower.
- Known crawlers and link previews are left out. So is any browser signed in to `/panel`, and every preview deployment.
- Country and city are approximate, worked out by Vercel from the connection. On your computer they are empty. Age, gender and job cannot be known from a web page.
- Changing `DATABASE_URL` changes the anonymous codes from that moment.
- Channels live in `src/lib/metrics/channels.ts`. The time zone for days is `TIME_ZONE` in `src/lib/metrics/queries.ts`.

On your computer, with `DATABASE_URL` empty, `npm run dev` uses a local database in `.data/`.

## 6. After the first deploy

- Run Lighthouse on the production URL, mobile profile. It has not been measured yet; see DECISIONS.md.
- Submit `https://brissiabenavente.com/sitemap.xml` in Google Search Console.
- Check the map on a phone and on desktop, in both themes.

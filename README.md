# DJ NightLight

A custom DJ website and operations platform for **DJ NightLight**.

This repository will contain both the public website and the private back office used to manage gigs, clients, invoices, payments, calendar sync, communication, media and social content.

## Product direction

DJ NightLight is not intended to be only a brochure website. The long-term goal is a single system in which one source of truth can drive:

- the public DJ website;
- gig and lead management;
- client and venue records;
- invoices and payment status;
- Stripe payments for the full invoice amount;
- a magic-link client portal for contract details and music wishes;
- Spotify-linked music requests;
- one-way synchronization to Google Calendar;
- automated booking and follow-up emails;
- a reusable media library;
- a photo post generator for Instagram and other social formats;
- future roles for additional DJs, a manager and content editors;
- future video generation, with Remotion as the preferred direction.

AI-generated copy or decision-making is deliberately **out of scope for the initial product**.

## Planned stack

- **Nuxt 4** — public website, admin application and server API
- **PostgreSQL** — primary application database
- **Docker Compose** — local and Unraid runtime
- **Nginx Proxy Manager** — reverse proxy on Unraid
- **Cloudflare** — DNS/proxy layer
- **Persistent Unraid storage** — uploaded media and generated files
- **Stripe** — full-amount customer payments
- **Google Calendar** — downstream calendar synchronization

The production application is intended to run on the existing Unraid server. A separate staging environment will be used before production deployments.

## Which Compose file to use

| Where | File | Command |
| --- | --- | --- |
| Local development | `docker-compose.yml` | `docker compose up --build` |
| Unraid (staging and production) | `docker-compose.unraid.yml` | `docker compose --env-file <env file> -f docker-compose.unraid.yml up -d --build` |

Both files attach `web` to the external Nginx Proxy Manager network (`proxynet`, or whatever `PROXY_NETWORK` says), because NPM forwards to `nightlight-web-1:3000`. Recreating the stack from a file without that network gives a 502, so always use `docker-compose.unraid.yml` on the server. The network must exist before either file starts; on a machine without Nginx Proxy Manager, create it once:

```bash
docker network create proxynet
```

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the server setup.

## Documentation

The full product, architecture and implementation plan is in:

- [docs/PROJECT_PLAN.md](docs/PROJECT_PLAN.md)
- [docs/PRIVACY.md](docs/PRIVACY.md) — inzage- en verwijderverzoeken van klanten (AVG): wat de export bevat en wat wissen doet en laat staan
- [docs/OFFLINE.md](docs/OFFLINE.md) — what the admin PWA keeps working offline, and how offline changes are synced
- [docs/SOCIAL_PUBLISHING.md](docs/SOCIAL_PUBLISHING.md) — Instagram connection (phase 1 of [#326](https://github.com/remco59/DJ-NightLight/issues/326))

## Implementation roadmap

The work has been split into implementation issues:

- **Phase 0 — Foundation:** [#1](https://github.com/remco59/DJ-NightLight/issues/1)–[#5](https://github.com/remco59/DJ-NightLight/issues/5)
- **Phase 1 — Core back office:** [#6](https://github.com/remco59/DJ-NightLight/issues/6)–[#8](https://github.com/remco59/DJ-NightLight/issues/8)
- **Phase 2 — Public website:** [#9](https://github.com/remco59/DJ-NightLight/issues/9)–[#10](https://github.com/remco59/DJ-NightLight/issues/10)
- **Phase 3 — Client portal:** [#11](https://github.com/remco59/DJ-NightLight/issues/11)–[#12](https://github.com/remco59/DJ-NightLight/issues/12)
- **Phase 4 — Invoicing & Stripe:** [#13](https://github.com/remco59/DJ-NightLight/issues/13)–[#14](https://github.com/remco59/DJ-NightLight/issues/14)
- **Phase 5 — Calendar & email automation:** [#15](https://github.com/remco59/DJ-NightLight/issues/15)–[#16](https://github.com/remco59/DJ-NightLight/issues/16)
- **Phase 6 — Media & post generator:** [#17](https://github.com/remco59/DJ-NightLight/issues/17)–[#18](https://github.com/remco59/DJ-NightLight/issues/18)
- **Phase 7 — Hardening & launch:** [#19](https://github.com/remco59/DJ-NightLight/issues/19)–[#20](https://github.com/remco59/DJ-NightLight/issues/20)
- **Future:** multi-user roles [#21](https://github.com/remco59/DJ-NightLight/issues/21), Remotion video generation [#22](https://github.com/remco59/DJ-NightLight/issues/22)

## Guiding principle

A gig should be entered once and reused everywhere. Client details, scheduling, invoicing, payment state, wishes, communication and public visibility should reference the same underlying records instead of becoming separate sources of truth.

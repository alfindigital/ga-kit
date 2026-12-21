# GAKit: Free Toolkit for Google Ads Advertisers

[![MIT License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

GAKit is a free web app (installable PWA) with small tools that Google Ads advertisers use every day: UTM links, QR codes, keyword lists, ad copy checks, and ROAS math. No signup and no backend: your inputs are processed in your browser.

**Try it: https://ga.alfindigital.com**

Note on privacy: your inputs are not sent to a server of ours, but the live site is hosted on Lovable and loads its visitor analytics script, and the YouTube Finder tool asks YouTube (oEmbed) for each video you paste. The interface is available in English and Indonesian.

## Tools

| Tool | Description |
|------|-------------|
| **UTM Builder** | Build campaign tracking URLs with UTM parameters + QR code export |
| **QR Generator** | Generate QR codes with custom colors and logo |
| **Keyword Combiner** | Combine keyword lists into combinations |
| **Keyword Mixer** | Mix base keywords with prefixes and suffixes |
| **Keyword Tools** | Remove duplicates, convert case, and bulk replace |
| **Negative Keywords** | Manage, deduplicate, and detect conflicts in negative keyword lists |
| **Ad Copy Validator** | Validate RSA headlines (30 characters) and descriptions (90 characters) |
| **Headline Analyzer** | Score and compare headlines on length, power words, CTA, and emotional triggers |
| **ROAS Calculator** | Return on Ad Spend, budget estimation, and break-even CPA |
| **URL Validator** | Validate URL format and structure (single or bulk); it checks syntax, it does not request the pages |
| **URL History** | Search, filter, and re-use the URLs you generated |
| **YouTube Finder** | Extract channel info from YouTube video URLs |

### App-level features
- Dark / light theme toggle
- English and Indonesian interface
- Font-size settings
- Keyboard shortcuts
- Installable PWA with an offline page

---

## Quick Start

### Prerequisites
- Node.js 18 or newer (npm), or [Bun](https://bun.sh)

### Install & run

```bash
# 1. Clone the repo
git clone https://github.com/alfindigital/ga-kit.git
cd ga-kit

# 2. Install dependencies
npm install
# or
bun install

# 3. Start dev server (http://localhost:8080)
npm run dev
# or
bun run dev
```

### Build for production

```bash
npm run build
# Output is in /dist, deploy to any static host (Vercel, Netlify, GitHub Pages, etc.)
```

### Preview production build

```bash
npm run preview
```

### Lint

```bash
npm run lint
```

---

## Project Structure

```
ga-kit/
├── public/            # Static assets (icons, og-image, offline.html)
├── src/
│   ├── components/    # Reusable UI components (layout, shadcn/ui wrappers)
│   ├── contexts/      # React contexts: Theme, FontSize, Language, Shortcuts
│   ├── hooks/         # Custom React hooks
│   ├── i18n/          # Translation files
│   ├── lib/           # Utility library functions
│   ├── pages/         # Route-level page components (one per tool)
│   └── utils/         # Pure utility functions
├── index.html         # App entry point with CSP & PWA meta
├── vite.config.ts     # Vite + PWA plugin configuration
├── tailwind.config.ts # Tailwind CSS configuration
└── package.json
```

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | React 18 |
| Language | TypeScript 5 |
| Build tool | Vite 6 |
| Styling | Tailwind CSS 3 + shadcn/ui |
| Routing | React Router v7 |
| Forms | React Hook Form + Zod |
| State | TanStack Query v5 |
| Charts | Recharts |
| QR codes | qrcode |
| Excel export | ExcelJS |
| PWA | vite-plugin-pwa (Workbox) |

---

## Configuration (Optional)

GAKit is fully client-side, no environment variables are required for local development.

If you fork and deploy to a custom domain, update the OG/Twitter meta tags in [`index.html`](index.html) with your own URL and image path.

Copy `.env.example` to `.env` for any optional build-time settings:

```bash
cp .env.example .env
```

---

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) first.

1. Fork the repository
2. Create your branch: `git checkout -b feat/my-feature`
3. Commit with [Conventional Commits](https://www.conventionalcommits.org): `git commit -m "feat: add new tool"`
4. Push and open a Pull Request

---

## Security

Please read [SECURITY.md](SECURITY.md) for responsible disclosure guidelines.

---

## License

MIT, copyright 2026 contributors, see [LICENSE](LICENSE).

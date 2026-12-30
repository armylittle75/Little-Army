# Little Army — one file mein sab kuch

`server.js` mein hi poori website, admin panel, aur backend maujood hai.
`package.json` sirf ek zaroori manifest file hai jo Node.js ko batati hai
ke `express` package install karna hai — is mein koi content nahi.

## Chalayein
```
npm install
npm start
```
- Shop: `http://localhost:3000/`
- Admin: `http://localhost:3000/admin.html`  (password: `littlearmy2026` — `server.js` ke top par badal dein)

## Ab sab kuch admin panel se hota hai — code kholne ki zaroorat nahi:
- **Settings tab** → WhatsApp number aur shop ka naam
- **Products tab** → naya product add karein ya purana remove karein
- **Categories tab** → naya category (jaise "Boys Wear") add/remove karein
- **Orders tab** → sab orders dekhein, status update karein

## Free hosting (Render.com)
1. Is folder ko GitHub repo mein upload karein.
2. Render.com → New → Web Service → apni repo select karein.
3. Build Command: `npm install`  |  Start Command: `npm start`
4. Deploy dabayein — 2-3 minute mein live link mil jayega.

Deploy karne ke baad sabse pehle **Admin → Settings** mein ja kar apna
asal WhatsApp number daal dein.

## Backend-connected storefront features

- Product search: `GET /api/search?q=...&limit=12`
- Outfit finder recommendations: `POST /api/quiz/recommendations` with `{ "who": "kids|baby|ladies|toys", "vibe": "casual|party|winter|gift", "budget": 1500 }`
- Three-item bundle pricing: `POST /api/bundle/quote` with `{ "productIds": ["id1", "id2", "id3"] }`. The server creates one-time, 24-hour deal tokens per product; checkout validates those tokens and calculates the saved order total server-side. The bundle discount is rejected if an admin-configured cost/margin floor prevents the full 10% offer.
- Product prices and discounts continue to be calculated by the server; checkout does not trust browser-submitted prices.

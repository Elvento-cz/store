# ELVENTO — modernizace webu a administrace

## Co je připraveno
- Nový responzivní veřejný katalog v tmavě modré / champagne gold identitě.
- Produkty se načítají z `data/catalog.json` přes Cloudflare Worker.
- Samostatná administrace `/admin/`.
- Přihlášení přes GitHub OAuth; povolené účty se kontrolují na serveru.
- GitHub access token se nikdy neposílá do prohlížeče. Worker ho ukládá do Cloudflare KV.
- Uložení katalogu vytváří Git commit přes GitHub Contents API.
- Validace produktů a HTTPS partnerských odkazů na serveru.

## Důležité omezení přístupu k repozitáři
Připojená GitHub integrace v ChatGPT má k `Elvento-cz/store` pouze oprávnění čtení (`push: false`). Proto nelze z této relace bezpečně zapsat commit do repozitáře. Soubory jsou připravené v tomto balíčku; k publikaci je potřeba udělit zapisovací oprávnění nebo je nahrát přes GitHub.

## 1. GitHub OAuth App
V GitHub → Settings → Developer settings → OAuth Apps → New OAuth App:
- Application name: `ELVENTO Admin`
- Homepage URL: `https://elvento-cz.github.io/store/`
- Authorization callback URL: `https://TVUJ-WORKER.workers.dev/auth/callback`
- Vytvořte OAuth App a poznamenejte si Client ID a Client Secret.

OAuth scope Worker žádá `read:user public_repo`. Uživatel, který se přihlásí, musí mít na repozitáři právo zapisovat. Do allowlistu přidejte pouze svůj přesný GitHub login.

## 2. Cloudflare Worker
1. V Cloudflare vytvořte KV namespace `ELVENTO_SESSIONS`.
2. V `wrangler.toml` nahraďte `DOPLN_KV_NAMESPACE_ID` skutečným ID namespace.
3. Nasaďte Worker přes Wrangler (nebo vytvořte Worker a vložte `worker/index.js`).
4. Nastavte proměnné `GITHUB_OWNER`, `GITHUB_REPO`, `GITHUB_BRANCH`, `CATALOG_PATH`, `GITHUB_CALLBACK_URL`, `ADMIN_URL`, `ALLOWED_ORIGIN`, `ADMIN_GITHUB_USERS`.
5. Nastavte secrets:
   - `GITHUB_CLIENT_ID`
   - `GITHUB_CLIENT_SECRET`
6. Worker URL vložte do `config.js` místo `https://DOPLN-WORKER-URL`.

Příklad CLI:
```bash
npm install -g wrangler
wrangler login
wrangler kv namespace create ELVENTO_SESSIONS
# zkopírujte vrácené ID do wrangler.toml
wrangler secret put GITHUB_CLIENT_ID
wrangler secret put GITHUB_CLIENT_SECRET
wrangler deploy
```

## 3. GitHub Pages
Nahrajte obsah balíčku do kořene repozitáře `Elvento-cz/store` (složku `worker` a `wrangler.toml` ponechte v repozitáři; Worker se nenasazuje GitHub Pages).
GitHub Pages publikuje `index.html`, `assets/`, `admin/`, `config.js` a `data/`.

## 4. Bezpečnostní poznámky
- Admin access token je náhodný neprůhledný token s platností 8 hodin; GitHub OAuth token zůstává pouze v KV na serveru.
- Přístup je řízen allowlistem `ADMIN_GITHUB_USERS`; nestačí jen znát URL administrace.
- Nepřidávejte OAuth Client Secret do žádného veřejného souboru.
- Doporučené další zpevnění před ostrým provozem: vlastní doména pro web i Worker pod stejnou registrable doménou, rate limiting na `/auth/login`, audit log a rotace OAuth secretu.
- Při nasazení zkontrolujte, že GitHub OAuth App má správný callback a Worker má správný `ADMIN_URL`.

## 5. Přidání produktu
Otevřete `https://elvento-cz.github.io/store/admin/`, přihlaste se přes GitHub a vyplňte formulář. Uložení proběhne přes Worker a vytvoří commit do `data/catalog.json`.

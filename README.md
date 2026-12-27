# Kirche im Aufbruch

Responsive Neugestaltung der Website mit Angular 21. Die Website wird als
statische Anwendung gebaut und ist für Cloudflare Pages vorbereitet. Seiten,
Veranstaltungen, Startseiten-Teaser und Navigation liegen als bearbeitbare
Dateien im Repository; der Inhalt wird beim Start und beim Build zu JSON
aufbereitet.

## Lokal ansehen

Voraussetzungen: Node.js `22.23.4` (siehe `.node-version`) und npm.

```bash
npm ci --include=dev
npm start
```

Danach `http://localhost:4200` öffnen. Der Start-Befehl erstellt zuerst die
statischen Inhaltsdateien unter `public/content/`.

## Inhalte im Browser bearbeiten

Nach der einmaligen GitHub- und Cloudflare-Einrichtung ist das Redaktionssystem
unter `https://IHRE-SEITEN-DOMAIN/admin/` erreichbar. Die Oberfläche ist auf
Deutsch. Redakteurinnen und Redakteure brauchen dafür nur einen Browser und
einen GitHub-Zugang mit Schreibrecht auf das Website-Repository; Git oder
Markdown müssen sie für die üblichen Änderungen nicht verwenden.
Die Seitenbearbeitung erfolgt im Browser, die Zugriffsrechte verwaltet GitHub.

- **Seiten**: vorhandene Informationsseiten bearbeiten oder neue Seiten
  anlegen. Titel, Seitenadresse und Inhalt werden getrennt verwaltet.
- **Veranstaltungen & Freizeiten**: Einträge anlegen, bearbeiten oder
  archivieren; Datum, Kategorie, Vorschautext, Bild und vollständige
  Detailseite sind einzelne Felder. „Im Jahresprogramm zeigen“ und „Auf der
  Startseite hervorheben“ steuern die Platzierung.
- **Startseite**: Texte, Bilder, Meldungen, Themenkarten und Programm-Teaser
  bearbeiten.
- **Navigation und Fußbereich**: Logo, Schnellzugriffe, Menüs und Fußlinks
  pflegen.

Beim Veröffentlichen werden die Dateien im Repository aktualisiert. Cloudflare
Pages baut und veröffentlicht die neue Version automatisch.

### Einmalige Einrichtung

1. Ein GitHub-Repository für dieses Projekt anlegen und die Projektdateien
   dorthin übertragen.
2. In Cloudflare Pages das Repository verbinden. Als Build-Befehl
   `npm ci --include=dev && npm run build` und als Ausgabeordner
   `dist/kirche-im-aufbruch/browser` eintragen. Die Node-Version auf
   `22.23.4` setzen.
3. In `public/admin/config.yml` `ORGANISATION/REPOSITORY` und die drei
   `IHRE-SEITEN-DOMAIN`-Platzhalter durch Repository und endgültige HTTPS-Domain
   ersetzen.
4. Eine GitHub OAuth App für die Domain einrichten. Als Callback-URL
   `https://IHRE-SEITEN-DOMAIN/api/auth/callback` verwenden. Die Werte
   `GITHUB_OAUTH_CLIENT_ID` und `GITHUB_OAUTH_CLIENT_SECRET` ausschließlich als
   Cloudflare-Pages-Umgebungsvariablen für Functions hinterlegen. Zusätzlich
   dort `SITE_URL` auf die endgültige HTTPS-Adresse ohne abschließenden Slash
   setzen. Geheimnisse nie in Dateien committen.
5. Den ersten erfolgreichen Pages-Deploy abwarten und `/admin/` sowie die
   Anmeldung mit einem GitHub-Konto testen, das Schreibrecht auf das
   Repository hat.

## Inhalte und Build

- `content/pages/*.md`: redaktionell bearbeitbare Unterseiten. Die
  Seitenadresse im Kopf der Datei muss eindeutig sein und mit `/` beginnen.
  `/`, `/start` und `/veranstaltungen/uebersicht` sind für die Start- und
  Programmseiten reserviert.
- `content/events/*.md`: Veranstaltungen und Freizeiten samt Detailtext.
- `content/home.json`: Startseiten-Inhalte und Teaser.
- `content/site.json`: Navigation, Schnellzugriffe, Logo und Fußlinks.
- `public/fileadmin/`: lokal gespeicherte Bilder und Dokumente der bisherigen
  Website.
- `scripts/build-content.mjs`: wandelt Markdown und JSON in statische Dateien
  unter `public/content/` um. Diese Dateien werden beim Build neu erstellt
  und nicht direkt gepflegt.

Der aktuelle Inhaltsstand enthält 22 bearbeitbare Informationsseiten und 20
Veranstaltungs-Detailseiten; 19 davon erscheinen im Jahresprogramm. Externe
Zielseiten bleiben externe Links.

## Cloudflare Pages

`wrangler.toml` enthält den Projektnamen, das aktuelle Compatibility-Datum und
den Ausgabeordner. Angular-Routen werden von Pages auf `index.html`
zurückgeführt. Die GitHub-Anmeldung für das Redaktionssystem läuft über Pages
Functions in `functions/`; sie prüft den OAuth-Zustand, verwendet PKCE und
erneuert ablaufende GitHub-Tokens. `public/_routes.json` begrenzt die Functions
auf diese Anmelde-Endpunkte.

Die vorhandenen Newsletter- und Veranstaltungs-Anmeldeformulare bleiben als
Formulare mit ihren Feldern und Auswahlmöglichkeiten erhalten. Sie verwenden
derzeit noch die POST-Endpunkte des bisherigen TYPO3-Auftritts. Vor der
Domain-Umschaltung muss der Formularversand mit dem Betreiber geklärt und
gegen das alte Backend getestet oder auf einen neuen Dienst umgestellt
werden; Zugangsdaten oder ein Ersatzdienst sind für dieses Projekt nicht
vorgegeben.

## Prüfen und bauen

```bash
npm test
npm run build
```

Die Installation nutzt `.npmrc` und gezielte `overrides`, weil das aktuelle
Decap-CMS-Paket veraltete Peer-Abhängigkeiten mitbringt. `npm audit` meldet
derzeit keine bekannten Schwachstellen; `npm ci` gibt aber noch Hinweise auf
einige nicht mehr gepflegte transitive CMS-Pakete. Bei einem CMS-Update die
Overrides erneut prüfen.

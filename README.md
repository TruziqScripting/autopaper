# AutoPaper

Nederlandse webapp voor autobedrijven en verkopers. Maak verkoopfacturen (btw en marge), offertes, koopovereenkomsten en inkoopverklaringen, bekijk ze als A4 en download een PDF. Alles blijft lokaal in de browser, zonder account.

## Mogelijkheden

- Verkoopfactuur met btw (21%) of margeregeling, extra regels en inruil
- Verkoopverklaring / koopovereenkomst met garantie en handtekeningen
- Inkoopverklaring met legitimatie en eigendomsverklaring
- Offerte met geldigheid en omzetten naar factuur of verkoopverklaring
- Kenteken als Nederlands geel plaatje, Europees wit plaatje met landcode, of chassisnummer (VIN)
- RDW-opvraag voor Nederlandse kentekens en VIN-decoder voor chassisnummers
- Bedrijfsgegevens met logo, automatisch op elk document
- Donkere en lichte modus, geschikt voor telefoon en desktop
- Back-up en terugzetten als JSON-bestand

## Starten

```bash
npm install
npm run dev
```

Productiebuild:

```bash
npm run build
npm run preview
```

De site is gebouwd voor GitHub Pages op `https://truziqscripting.github.io/autopaper/`. Vite gebruikt daarom de basis `/autopaper/`. Een push naar `main` publiceert `dist` via `.github/workflows/deploy.yml`.

De gegevens staan in `localStorage` onder de sleutel `autopaper.store.v1`.

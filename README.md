# AutoPaper

Nederlandse webapp voor autobedrijven en particuliere verkopers. Maak verkoopfacturen (btw en marge), offertes, koopovereenkomsten en inkoopverklaringen, bekijk ze als A4 en download een PDF. Zonder account blijft alles lokaal in de browser. Met een account (magic link, geen wachtwoord) synchroniseren profiel, documenten en het klantboek via Supabase.

## Mogelijkheden

- Verkoopfactuur met btw (21%) of margeregeling, extra regels en inruil
- Verkoopverklaring / koopovereenkomst met garantie en handtekeningen (vinger of muis, plus een standaard handtekening van de verkoper)
- Inkoopverklaring met legitimatie, eigendomsverklaring en handtekeningen
- Betalingsblok per document aan of uit (betaalwijze, IBAN, termijn en instructie)
- Prijsinvoer inclusief of exclusief 21% btw, met terugrekening
- Klantboek: relaties zoeken, filteren, bewerken en opnieuw kiezen in een document
- Deeltekst voor WhatsApp of e-mail, en PDF-bestandsnamen met documentnummer en kenteken
- Te installeren op het iPhone-beginscherm
- Offerte met geldigheid en omzetten naar factuur of verkoopverklaring
- Kenteken als Nederlands geel plaatje, Europees wit plaatje met landcode, of chassisnummer (VIN)
- RDW-opvraag voor Nederlandse kentekens en VIN-decoder voor chassisnummers
- Mijn gegevens als bedrijf (logo, KvK, btw) of als particulier, automatisch op elk document
- Donkere en lichte modus, geschikt voor telefoon en desktop, met statussen Concept, Verzonden, Betaald en Vervallen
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

De gegevens staan in `localStorage` onder de sleutel `autopaper.store.v1`. Een optioneel Supabase-account gebruikt alleen de publishable key (`VITE_SUPABASE_URL` en `VITE_SUPABASE_PUBLISHABLE_KEY`); er hoort nooit een service-role key in de app.

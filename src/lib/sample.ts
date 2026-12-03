import type { AutoDocument, Company, Store, TradeIn, Vehicle } from '../types';
import { createDocument } from './documents';
import { addDaysISO, todayISO } from './format';

function vehicle(partial: Omit<Vehicle, 'idMode' | 'euCountry'> & Partial<Pick<Vehicle, 'idMode' | 'euCountry'>>): Vehicle {
  return { idMode: 'nl', euCountry: 'DE', ...partial };
}

function trade(partial: Omit<TradeIn, 'idMode' | 'euCountry' | 'vin'> & Partial<Pick<TradeIn, 'idMode' | 'euCountry' | 'vin'>>): TradeIn {
  return { idMode: 'nl', euCountry: 'DE', vin: '', ...partial };
}

export function sampleCompany(): Company {
  return {
    profileType: 'bedrijf',
    name: 'Autohuis De Linde',
    logo: '',
    address: 'Europalaan 12',
    postcode: '3526 KS',
    city: 'Utrecht',
    kvk: '72314589',
    btw: 'NL857264193B01',
    iban: 'NL91 ABNA 0417 1643 00',
    phone: '030 720 18 40',
    email: 'verkoop@autohuisdelinde.nl',
    website: 'www.autohuisdelinde.nl',
    paymentTermDays: 14,
    footer: 'Op al onze leveringen zijn onze algemene voorwaarden van toepassing. Het voertuig blijft eigendom van Autohuis De Linde tot de koopprijs volledig is voldaan.',
    signature: '',
    idType: '',
    idNumber: '',
  };
}

function withNumber(base: AutoDocument, patch: Partial<AutoDocument>): AutoDocument {
  return {
    ...base,
    ...patch,
    id: base.id,
    number: base.number,
    paymentReference: base.number,
  };
}

export function appendSample(store: Store, replaceCompany: boolean): Store {
  const today = todayISO();
  const replace = replaceCompany || !store.company.name.trim();
  let next: Store = {
    ...store,
    company: replace ? sampleCompany() : store.company,
    profileUpdatedAt: replace ? new Date().toISOString() : store.profileUpdatedAt,
    documents: [...store.documents],
  };

  const specs: Array<(doc: AutoDocument) => AutoDocument> = [
    (doc) => withNumber(doc, {
      status: 'openstaand',
      date: addDaysISO(today, -2),
      dueDate: addDaysISO(today, 12),
      place: 'Utrecht',
      vatMode: 'btw',
      priceIncludesVat: true,
      vehiclePrice: 14950,
      updatedAt: new Date().toISOString(),
      vehicle: vehicle({
        kenteken: 'K-452-LX',
        merk: 'Volkswagen',
        model: 'Golf 1.5 TSI',
        bouwjaar: '2019',
        kilometerstand: '84520',
        vin: 'WVWZZZAUZKW123456',
        brandstof: 'Benzine',
        kleur: 'Grijs',
        meldcode: '4821',
        apkVervaldatum: '2027-06-12',
      }),
      party: {
        kind: 'particulier',
        name: 'Jan de Vries',
        contact: '',
        address: 'Bergstraat 18',
        postcode: '3512 AB',
        city: 'Utrecht',
        email: 'jan.devries@email.nl',
        phone: '06 1842 33 90',
        kvk: '',
        btw: '',
        idType: '',
        idNumber: '',
      },
      lineItems: [
        { id: 'aflever', description: 'Afleverkosten', amount: 295 },
        { id: 'garantie', description: 'Garantiepakket 12 maanden', amount: 495 },
      ],
      tradeIn: trade({
        enabled: true,
        kenteken: '64-ZF-PG',
        description: 'Fiat Punto',
        kilometerstand: '186400',
        value: 1500,
      }),
      paymentMethod: 'bank',
      notes: 'Aflevering inclusief wasbeurt en een volle tank.',
    }),
    (doc) => withNumber(doc, {
      status: 'betaald',
      date: addDaysISO(today, -18),
      dueDate: addDaysISO(today, -4),
      place: 'Utrecht',
      vatMode: 'marge',
      priceIncludesVat: true,
      vehiclePrice: 8750,
      updatedAt: new Date(Date.now() - 120_000).toISOString(),
      vehicle: vehicle({
        idMode: 'vin',
        kenteken: '',
        merk: 'BMW',
        model: '320d',
        bouwjaar: '2014',
        kilometerstand: '167430',
        vin: 'WBA8E9G50GNU12345',
        brandstof: 'Diesel',
        kleur: 'Zwart',
        meldcode: '9033',
        apkVervaldatum: '2026-11-02',
      }),
      party: {
        kind: 'particulier',
        name: 'Sandra Bakker',
        contact: '',
        address: 'Kerkweg 7',
        postcode: '3811 CD',
        city: 'Amersfoort',
        email: 's.bakker@email.nl',
        phone: '06 2290 14 55',
        kvk: '',
        btw: '',
        idType: '',
        idNumber: '',
      },
      paymentMethod: 'pin',
      notes: '',
    }),
    (doc) => withNumber(doc, {
      status: 'verstuurd',
      date: today,
      validUntil: addDaysISO(today, 14),
      place: 'Utrecht',
      vatMode: 'btw',
      priceIncludesVat: true,
      vehiclePrice: 23450,
      updatedAt: new Date(Date.now() - 30_000).toISOString(),
      vehicle: vehicle({
        idMode: 'eu',
        euCountry: 'DE',
        kenteken: 'B-AB 1234',
        merk: 'Audi',
        model: 'A3 Sportback 35 TFSI',
        bouwjaar: '2021',
        kilometerstand: '62180',
        vin: 'WAUZZZ8V4MA012345',
        brandstof: 'Benzine',
        kleur: 'Wit',
        meldcode: '2219',
        apkVervaldatum: '2027-03-28',
      }),
      party: {
        kind: 'bedrijf',
        name: 'Hendriks Installatie B.V.',
        contact: 'Daan Hendriks',
        address: 'Nijverheidsweg 22',
        postcode: '3433 NP',
        city: 'Nieuwegein',
        email: 'daan@hendriks-installatie.nl',
        phone: '030 600 12 40',
        kvk: '81223344',
        btw: 'NL812233445B01',
        idType: '',
        idNumber: '',
      },
      lineItems: [{ id: 'wielen', description: 'Winterwielen 17 inch', amount: 890 }],
      tradeIn: trade({
        enabled: true,
        idMode: 'eu',
        euCountry: 'BE',
        kenteken: '1-ABC-234',
        description: 'Volkswagen Polo (schatting)',
        kilometerstand: '98000',
        value: 4500,
      }),
      paymentMethod: 'bank',
      notes: 'Inruilwaarde is een schatting en wordt definitief na inspectie in de werkplaats.',
    }),
    (doc) => withNumber(doc, {
      status: 'getekend',
      date: addDaysISO(today, -1),
      deliveryDate: addDaysISO(today, 1),
      place: 'Utrecht',
      vatMode: 'btw',
      priceIncludesVat: true,
      vehiclePrice: 18900,
      updatedAt: new Date(Date.now() - 90_000).toISOString(),
      vehicle: vehicle({
        kenteken: 'K-882-RT',
        merk: 'Kia',
        model: 'Niro 1.6 GDi Hybrid',
        bouwjaar: '2022',
        kilometerstand: '41250',
        vin: 'KNACC81GFN5123456',
        brandstof: 'Hybride',
        kleur: 'Blauw',
        meldcode: '7740',
        apkVervaldatum: '2028-01-19',
      }),
      party: {
        kind: 'particulier',
        name: 'Lotte Vermeulen',
        contact: '',
        address: 'Oranjelaan 104',
        postcode: '3701 GH',
        city: 'Zeist',
        email: 'lotte.vermeulen@email.nl',
        phone: '06 4188 20 13',
        kvk: '',
        btw: '',
        idType: '',
        idNumber: '',
      },
      paymentMethod: 'bank',
      warranty: 'Eigen garantie, 6 maanden',
      additionalAgreements: 'Inclusief een tweede set 16 inch lichtmetalen velgen. Aflevering na proefrit en betaling.',
    }),
    (doc) => withNumber(doc, {
      status: 'getekend',
      date: addDaysISO(today, -6),
      place: 'Utrecht',
      vatMode: 'marge',
      priceIncludesVat: true,
      vehiclePrice: 4250,
      updatedAt: new Date(Date.now() - 150_000).toISOString(),
      vehicle: vehicle({
        kenteken: '12-RT-KG',
        merk: 'Peugeot',
        model: '208 1.2 PureTech',
        bouwjaar: '2016',
        kilometerstand: '128900',
        vin: 'VF3CCHMZ0GW123456',
        brandstof: 'Benzine',
        kleur: 'Rood',
        meldcode: '3358',
        apkVervaldatum: '2026-09-04',
      }),
      party: {
        kind: 'particulier',
        name: 'Mohammed El Amrani',
        contact: '',
        address: 'Acaciastraat 45',
        postcode: '3551 GP',
        city: 'Utrecht',
        email: 'm.elamrani@email.nl',
        phone: '06 5120 77 64',
        kvk: '',
        btw: '',
        idType: 'rijbewijs',
        idNumber: '5098765432',
      },
      paymentMethod: 'contant',
      iban: '',
      notes: 'Sleutels, kentekenbewijs en onderhoudsboekje ontvangen.',
    }),
  ];

  const types = ['factuur', 'factuur', 'offerte', 'verkoopverklaring', 'inkoopverklaring'] as const;
  types.forEach((type, index) => {
    const created = createDocument(type, next);
    const doc = specs[index](created.doc);
    next = {
      ...next,
      counters: created.counters,
      documents: [...next.documents, doc],
    };
  });

  return next;
}

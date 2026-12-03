import { useEffect } from 'react';
import { X } from 'lucide-react';

export function PrivacyLink({
  onOpen,
  placement = 'page',
}: {
  onOpen: () => void;
  placement?: 'page' | 'editor' | 'preview';
}) {
  const placementClass = placement === 'page' ? '' : ` privacy-foot-${placement}`;
  return (
    <footer className={`privacy-foot${placementClass} no-print`}>
      <button type="button" onClick={onOpen}>Privacyverklaring</button>
    </footer>
  );
}

export function PrivacyModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-back no-print" onMouseDown={onClose}>
      <div
        className="modal privacy-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="privacy-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="privacy-head">
          <div>
            <h2 id="privacy-title">Privacyverklaring</h2>
            <p className="privacy-updated">Laatst bijgewerkt: december 2026</p>
          </div>
          <button type="button" className="icon-btn" aria-label="Sluiten" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className="privacy-body">
          <section>
            <h3>Over AutoPaper</h3>
            <p>
              AutoPaper is een webapplicatie voor het opstellen en exporteren van autodocumenten:
              een verkoopfactuur, een verkoopverklaring, een inkoopverklaring en een offerte.
            </p>
          </section>
          <section>
            <h3>Welke gegevens verwerken wij</h3>
            <p>Je vult zelf in wat er op een document komt. Daarbij kunnen deze gegevens horen:</p>
            <ul>
              <li>
                <strong>Profielgegevens.</strong> Bedrijfs- of persoonsgegevens, adres, contactgegevens, IBAN, KvK- en btw-nummer, en optioneel een logo, legitimatie en handtekening.
              </li>
              <li>
                <strong>Document- en klantboekgegevens.</strong> NAW-gegevens van relaties, optioneel legitimatiegegevens, voertuiggegevens en handtekeningen.
              </li>
              <li>
                <strong>Accountgegevens.</strong> Je e-mailadres en een versleuteld wachtwoord, om in te loggen via Supabase Auth. Een vergeten wachtwoord stel je opnieuw in via een herstellink in je e-mail.
              </li>
            </ul>
          </section>
          <section>
            <h3>Opslag en beveiliging</h3>
            <p>
              Zonder account blijven alle gegevens uitsluitend lokaal op je eigen apparaat, in de opslag van de browser (localStorage). Er gaat dan niets naar een server.
            </p>
            <p>
              Met een account worden je gegevens opgeslagen bij Supabase in de Europese Unie, in de regio Frankfurt (eu-central-1). Die opslag is beveiligd met Row Level Security, zodat alleen jouw eigen account toegang heeft tot jouw gegevens.
            </p>
          </section>
          <section>
            <h3>Externe opzoekdiensten</h3>
            <p>Een kenteken of chassisnummer zoeken gebeurt alleen als je daar zelf om vraagt.</p>
            <ul>
              <li>Bij het opzoeken van een Nederlands kenteken wordt alleen het kenteken opgevraagd bij de openbare RDW Open Data API.</li>
              <li>Bij het opzoeken van een chassisnummer (VIN) wordt alleen het VIN opgevraagd bij de openbare NHTSA vPIC API.</li>
            </ul>
            <p>Er worden geen persoons- of klantgegevens naar deze diensten verstuurd.</p>
          </section>
          <section>
            <h3>Bewaartermijn, export en jouw rechten</h3>
            <p>
              Je houdt zelf de controle over je gegevens. Je kunt ze op elk moment aanpassen, exporteren als JSON-back-up, en direct definitief verwijderen.
            </p>
            <p>
              Met een account doe je dat via de knop <strong>Account en alle gegevens verwijderen</strong>. Daarmee worden je account, je profiel, je documenten en je klantboek gewist, in de cloud en in deze browser.
            </p>
            <p>
              Werk je zonder account, dan gebruik je <strong>Lokale gegevens wissen</strong>. Dat verwijdert de gegevens die in deze browser staan.
            </p>
            <p>AutoPaper bewaart geen aparte kopie nadat je de gegevens hebt gewist.</p>
          </section>
        </div>
      </div>
    </div>
  );
}

import { computeTotals, lineTotal } from '../data/documents';
import { TVA_ZERO_MENTION } from '../data/defaults';
import type { Client, Doc, Settings } from '../data/types';
import { frDate, frNum, money } from '../lib/format';

/** Printable A4 document. All text here is French (it is sent to the customer). */
export function DocumentView({
  doc,
  client,
  settings,
  linkedNumber,
}: {
  doc: Doc;
  client?: Client;
  settings: Settings;
  linkedNumber?: string;
}) {
  const co = settings.company;
  const t = computeTotals(doc);
  const isDevis = doc.type === 'devis';
  return (
    <article className="paper">
      <header className="paper-head">
        <div className="paper-company">
          <h2>{co.name}</h2>
          {co.address && <div>{co.address}</div>}
          {(co.postalCode || co.city) && <div>{[co.postalCode, co.city].filter(Boolean).join(' ')}</div>}
          {co.phone && <div>Tél. : {co.phone}</div>}
          {co.email && <div>{co.email}</div>}
          {co.siret && <div>SIRET : {co.siret}</div>}
          {co.tvaNumber && <div>N° TVA : {co.tvaNumber}</div>}
        </div>
        <div className="paper-title">
          <h1>{isDevis ? 'DEVIS' : 'FACTURE'}</h1>
          <div className="paper-number">N° {doc.number}</div>
          <div>Date : {frDate(doc.date)}</div>
          <div>
            {isDevis ? 'Valable jusqu’au' : 'Échéance'} : {frDate(doc.dueDate)}
          </div>
          {linkedNumber && <div>{isDevis ? 'Facture' : 'Selon devis'} n° {linkedNumber}</div>}
        </div>
      </header>

      <section className="paper-client">
        <div className="label">{isDevis ? 'Client' : 'Facturé à'}</div>
        {client ? (
          <>
            <b>{client.name}</b>
            {client.address && <div>{client.address}</div>}
            {(client.postalCode || client.city) && <div>{[client.postalCode, client.city].filter(Boolean).join(' ')}</div>}
            {client.phone && <div>Tél. : {client.phone}</div>}
            {client.email && <div>{client.email}</div>}
            {client.siret && <div>SIRET : {client.siret}</div>}
          </>
        ) : (
          <i>Client non renseigné</i>
        )}
      </section>

      {doc.title && (
        <p className="paper-subject">
          <b>Objet :</b> {doc.title}
        </p>
      )}

      <table className="paper-lines">
        <thead>
          <tr>
            <th>Désignation</th>
            <th className="num">Qté</th>
            <th>Unité</th>
            <th className="num">P.U. HT</th>
            <th className="num">Total HT</th>
          </tr>
        </thead>
        <tbody>
          {doc.lines.map((l) =>
            l.kind === 'title' ? (
              <tr key={l.id} className="section">
                <td colSpan={5}>{l.designation}</td>
              </tr>
            ) : (
              <tr key={l.id}>
                <td>{l.designation}</td>
                <td className="num">{frNum(l.qty)}</td>
                <td>{l.unit}</td>
                <td className="num">{money(l.unitPrice)}</td>
                <td className="num">{money(lineTotal(l))}</td>
              </tr>
            ),
          )}
        </tbody>
      </table>

      <div className="paper-bottom">
        <div className="paper-notes">
          {doc.tvaRate === 0 && <p>{TVA_ZERO_MENTION}</p>}
          {doc.notes && <p className="pre">{doc.notes}</p>}
          {!isDevis && co.iban && (
            <p>
              Règlement par virement — IBAN : {co.iban}
              {co.bic ? ` — BIC : ${co.bic}` : ''}
            </p>
          )}
        </div>
        <table className="paper-totals">
          <tbody>
            <tr>
              <td>Total HT</td>
              <td>{money(t.ht)}</td>
            </tr>
            <tr>
              <td>TVA ({frNum(doc.tvaRate)} %)</td>
              <td>{money(t.tva)}</td>
            </tr>
            <tr className="grand">
              <td>Total TTC</td>
              <td>{money(t.ttc)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {isDevis && (
        <div className="paper-sign">
          <div>
            Bon pour accord
            <br />
            <small>Date, signature et mention « Bon pour accord »</small>
          </div>
        </div>
      )}

      <footer className="paper-foot">{isDevis ? settings.devisFooter : settings.factureFooter}</footer>
    </article>
  );
}

/* ────────────────────────────────────────────────────────────────
   L'invitation qu'un courriel porte pour le calendrier (RFC 5545, iTIP).

   Outlook, Gmail ou le calendrier d'un téléphone l'ouvrent et l'ajoutent :
   REQUEST pour l'entretien fixé ou déplacé, CANCEL pour l'annulation. Le
   même identifiant (UID) d'un envoi à l'autre, et un numéro de séquence
   qui croît : la dernière invitation remplace les précédentes.

   L'organisateur est l'adresse qui envoie : aucune réponse n'est demandée
   aux destinataires (RSVP=FALSE).
   ──────────────────────────────────────────────────────────────── */

export interface Invitation {
  methode: 'REQUEST' | 'CANCEL';
  contenu: string;
}

interface Personne {
  nom: string;
  email: string;
}

/** Un texte d'iCalendar : la barre oblique, le point-virgule, la virgule et le retour à la ligne échappés. */
const texte = (v: string) =>
  v.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Un nom entre guillemets, dans un paramètre (CN) : sans guillemet ni retour à la ligne. */
const parametre = (v: string) => `"${v.replace(/["\r\n]/g, '')}"`;

/** « 20261215T100000Z » : un instant en UTC. */
const instant = (d: Date) =>
  d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');

/**
 * Une ligne repliée à 75 octets au plus (RFC 5545, 3.1) : la suite commence
 * par une espace. Un caractère n'est jamais coupé en deux.
 */
function replier(ligne: string): string {
  const morceaux: string[] = [];
  let courant = '';
  let octets = 0;
  for (const c of ligne) {
    const taille = Buffer.byteLength(c, 'utf8');
    const limite = morceaux.length === 0 ? 75 : 74;
    if (octets + taille > limite) {
      morceaux.push(courant);
      courant = '';
      octets = 0;
    }
    courant += c;
    octets += taille;
  }
  morceaux.push(courant);
  return morceaux.join('\r\n ');
}

export function invitationCalendrier(o: {
  methode: 'REQUEST' | 'CANCEL';
  uid: string;
  sequence: number;
  debut: Date;
  fin: Date;
  titre: string;
  lieu: string | null;
  description: string;
  organisateur: Personne;
  participants: readonly Personne[];
  maintenant?: Date;
}): Invitation {
  const lignes = [
    'BEGIN:VCALENDAR',
    'PRODID:-//Teranga//Campagne d evaluation//FR',
    'VERSION:2.0',
    'CALSCALE:GREGORIAN',
    `METHOD:${o.methode}`,
    'BEGIN:VEVENT',
    `UID:${o.uid}`,
    `SEQUENCE:${o.sequence}`,
    `DTSTAMP:${instant(o.maintenant ?? new Date())}`,
    `DTSTART:${instant(o.debut)}`,
    `DTEND:${instant(o.fin)}`,
    `SUMMARY:${texte(o.titre)}`,
    ...(o.lieu ? [`LOCATION:${texte(o.lieu)}`] : []),
    `DESCRIPTION:${texte(o.description)}`,
    `ORGANIZER;CN=${parametre(o.organisateur.nom)}:mailto:${o.organisateur.email}`,
    ...o.participants.map(
      (p) =>
        `ATTENDEE;CN=${parametre(p.nom)};ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=FALSE:mailto:${p.email}`,
    ),
    `STATUS:${o.methode === 'CANCEL' ? 'CANCELLED' : 'CONFIRMED'}`,
    'TRANSP:OPAQUE',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return { methode: o.methode, contenu: `${lignes.map(replier).join('\r\n')}\r\n` };
}

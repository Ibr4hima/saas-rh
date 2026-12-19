import { deElide, premierDuMois } from '@teranga/contracts';

/* ────────────────────────────────────────────────────────────────
   Ce que disent les courriels, et à quoi ils ressemblent.

   Court, et rien de plus que ce que la plateforme montre déjà à la même
   personne : un courriel se transfère, se lit par-dessus l'épaule, dort dans
   une boîte des années. Le reste se lit sur la plateforme, derrière un mot
   de passe.

   L'habit suit la charte de l'APIX de 2026, comme le certificat d'APIX
   Academy (ADR-0186) : une feuille blanche sur le fond #F5F7F9 ; en tête,
   le nom de l'organisation et « Direction du Capital Humain » au-dessus
   d'un filet ; un surtitre, le titre souligné d'un filet orange. Rien en
   bas de la feuille : ni bande ni courbe.

   Léger, pour arriver vite et dans la boîte de réception, comme les
   courriels du vote (ADR-0410) : aucune image, aucune police à télécharger,
   aucune pièce jointe. Et aucun lien, sauf ceux qui portent un jeton
   (l'invitation, le mot de passe oublié) : le service d'envoi réécrit
   chaque lien pour compter les clics, et pour Microsoft 365 un lien qui
   mène ailleurs que là où il le dit ressemble à de l'hameçonnage. Les
   autres courriels écrivent l'adresse du site en toutes lettres, sans
   « https:// ».

   La mise en page tient dans des tableaux et des styles en ligne, et chaque
   effet a son repli : Outlook sur Windows dessine des angles droits, mais le
   bouton reste arrondi (VML) ; le thème sombre assombrit le fond, la feuille
   reste blanche.
   ──────────────────────────────────────────────────────────────── */

export interface ContenuCourriel {
  subject: string;
  text: string;
  html: string;
}

/** Ce qu'un courriel dit, gardé tel quel jusqu'à son départ. */
export type Gabarit =
  | {
      nom: 'invitation';
      prenom: string;
      organisation: string;
      lien: string;
      /** ISO 8601. */
      expireLe: string;
      /** Absent : un nouveau compte (cf. AccueilInvitation). */
      accueil?: 'retour' | 'compte';
    }
  | { nom: 'notification'; prenom: string; organisation: string; titre: string }
  | { nom: 'reinitialisation'; prenom: string; organisation: string; lien: string }
  | { nom: 'code_connexion'; prenom: string; organisation: string; code: string }
  | ({ nom: 'accuse_candidature' } & AuCandidat)
  | ({ nom: 'refus_candidature' } & AuCandidat)
  | EtapeDeLaCampagne;

/**
 * Une étape de la campagne d'évaluation, annoncée à qui doit agir ensuite
 * (ADR-0299) : `prenom` est celui du destinataire. Les noms sont ceux du
 * jour de l'étape ; le lien se compose au départ, sur l'adresse du site.
 */
export type EtapeDeLaCampagne = { prenom: string; organisation: string; annee: number } & (
  | { nom: 'auto_transmise'; agent: string; agentId: string; aNouveau: boolean }
  | {
      nom: 'evaluation_a_valider';
      n1: string;
      /** AAAA-MM-JJ : la fin de la période. */ jusquau: string;
    }
  | { nom: 'fiche_au_n2'; n1: string; agent: string; agentId: string }
  | {
      nom: 'evaluation_validee';
      agent: string;
      agentId: string;
      /**
       * Où en est la fiche (ADR-0417) : en attente de la partie réservée,
       * puis au N+2 ou à la DCH ; arrivée chez le N+2 ; partie à la DCH.
       */
      suite: SuiteDeLaValidation;
    }
  | {
      nom: 'commentaires_du_n2';
      n2: string;
      agent: string;
      agentId: string;
      /** Le N+2 a écrit un mot ; sinon, la fiche est partie sans commentaire. */
      avecCommentaires: boolean;
    }
  | {
      /** Un import de la DCH a ajouté des objectifs à sa fiche commencée (ADR-0441). */
      nom: 'objectifs_corriges';
      /** L'auto-évaluation déjà transmise lui revient, ses réponses gardées. */
      rendue: boolean;
      /** Les objectifs à noter : les nouveaux, rendue ; sinon, ceux encore sans note. */
      aNoter: number;
      /** AAAA-MM-JJ : la fin de la campagne, rendue ; sinon, celle de l'auto-évaluation. */
      jusquau: string;
    }
);

/** La suite de la fiche, une fois validée par l'agent (ADR-0417). */
export type SuiteDeLaValidation = 'reservee_puis_n2' | 'reservee_puis_dch' | 'n2' | 'dch';

/** Ce que disent les courriels au candidat : l'accusé de réception, le refus. */
interface AuCandidat {
  prenom: string;
  organisation: string;
  poste: string;
  reference: string | null;
}

/** Ce qui ne se décide qu'au départ : l'adresse du site, l'année. */
export interface Rendu {
  portail: string;
  annee?: number;
}

/** Les couleurs de la charte : ses deux principales, et deux de ses secondaires pour le texte. */
const BLEU = '#004f91';
const ORANGE = '#ca631f';
/** L'orange des petits textes : #ca631f n'atteint pas 4,5:1 sur le blanc. */
const ORANGE_TEXTE = '#b14600';
const ANTHRACITE = '#383838';
const ARDOISE = '#546775';
const FILET = '#dfe6ee';
const FOND = '#f5f7f9';

/** Les polices du système : rien à télécharger (ADR-0410). */
const TEXTE = "'Segoe UI',Roboto,'Helvetica Neue',Helvetica,Arial,sans-serif";
/** L'en-tête, en capitales serrées, à défaut d'Anton. */
const ETROITE = "'Arial Narrow','Helvetica Neue',Arial,sans-serif";

/** L'adresse du site, en toutes lettres : « app.rh-apix.com », sans « https:// ». */
const enToutesLettres = (portail: string) =>
  portail.replace(/^https?:\/\//, '').replace(/\/+$/, '');

/** Le surtitre de chaque courriel : ce dont il parle, d'un mot. */
const SURTITRES: Record<Gabarit['nom'], string> = {
  invitation: 'Portail RH',
  reinitialisation: 'Portail RH',
  code_connexion: 'Portail RH',
  notification: 'Notification',
  accuse_candidature: 'Recrutement',
  refus_candidature: 'Recrutement',
  auto_transmise: 'Évaluation annuelle',
  evaluation_a_valider: 'Évaluation annuelle',
  fiche_au_n2: 'Évaluation annuelle',
  evaluation_validee: 'Évaluation annuelle',
  commentaires_du_n2: 'Évaluation annuelle',
  objectifs_corriges: 'Évaluation annuelle',
};

const echapper = (v: string) =>
  v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Un texte à lire, échappé, aux espaces insécables de la typographie
 * française : avant « ? », « ! », « : », « ; », dans les guillemets et dans
 * une date (« 14 novembre 2026 » ne se coupe pas).
 */
const enClair = (v: string) =>
  echapper(v)
    .replace(/ ([?!:;»])/g, '\u00a0$1')
    .replace(/« /g, '«\u00a0')
    .replace(/(\d{1,2}(?:er)?) (\p{Ll}+) (\d{4})/gu, '$1\u00a0$2\u00a0$3');

const dateLongue = (iso: string) =>
  premierDuMois(
    new Date(iso).toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'Africa/Dakar',
    }),
  );

/** « au poste de Chargé d'études », « au poste d'Analyste ». */
const auPoste = (poste: string) => `au poste ${deElide(poste).replace("'", '’')}${poste}`;

/** L'objet dit la chose, sans le nom de l'organisation devant. */
export function objetDe(g: Gabarit): string {
  if (g.nom === 'invitation') return 'Votre accès au portail RH';
  if (g.nom === 'reinitialisation') return 'Votre mot de passe';
  // Le code n'est ni dans l'objet ni dans l'aperçu : la notification d'un
  // téléphone verrouillé ne le montre pas.
  if (g.nom === 'code_connexion') return 'Votre code de vérification';
  if (g.nom === 'refus_candidature') return `Votre candidature ${auPoste(g.poste)}`;
  if (g.nom === 'accuse_candidature') {
    return `Nous avons bien reçu votre candidature ${auPoste(g.poste)}`;
  }
  if (g.nom === 'notification') return g.titre;
  return etapeDeLaCampagne(g).objet;
}

/** Les pages de la campagne sur le site (apps/web/lib/campagne.ts). */
const CAMPAGNE = '/evaluation-annuelle';

/**
 * Ce que la validation de l'agent a fait de la fiche, signée du N+1 à la
 * transmission (ADR-0422), ou ce qu'elle lui laisse quand la fiche est
 * partie avant, sans sa partie réservée (ADR-0417).
 */
const APRES_LA_VALIDATION: Record<SuiteDeLaValidation, string> = {
  reservee_puis_n2:
    'Validez maintenant la partie réservée : la fiche partira ensuite au N+2 pour ses commentaires.',
  reservee_puis_dch: 'Validez maintenant la partie réservée : la fiche partira ensuite à la DCH.',
  n2: 'La fiche est partie au N+2 pour ses commentaires.',
  dch: 'La fiche a été transmise à la DCH.',
};

/**
 * Ce que dit le courriel d'une étape de la campagne : l'objet, la phrase, et
 * la page de la plateforme où se fait le geste, vers laquelle mène la cloche
 * (le courriel, lui, n'a pas de lien : ADR-0410). Rien de l'évaluation
 * elle-même : elle se lit sur la plateforme.
 */
function etapeDeLaCampagne(g: EtapeDeLaCampagne): {
  objet: string;
  titre: string;
  texte: string;
  chemin: string;
  apres: string[];
} {
  switch (g.nom) {
    case 'auto_transmise':
      return {
        objet: g.aNouveau
          ? `${g.agent} vous a transmis à nouveau son auto-évaluation`
          : `${g.agent} vous a transmis son auto-évaluation`,
        titre: 'Auto-évaluation transmise',
        texte: g.aNouveau
          ? `${g.agent} a modifié son auto-évaluation et vous l’a transmise à nouveau.`
          : `${g.agent} vous a transmis son auto-évaluation. Vous pouvez la consulter dès maintenant, avant l’entretien d’évaluation.`,
        chemin: `${CAMPAGNE}/equipe/${g.agentId}`,
        apres: [],
      };
    case 'evaluation_a_valider':
      return {
        objet: 'Votre évaluation est à valider',
        titre: 'Évaluation à valider',
        texte: `${g.n1} vous a transmis votre évaluation. Prenez-en connaissance, puis validez-la.`,
        // La cloche mène à la question des commentaires, comme « Valider mon
        // évaluation » de l'accueil (ADR-0437, ADR-0447).
        chemin: `${CAMPAGNE}/mon-evaluation#commentaires`,
        apres: [`Vous pouvez la valider jusqu’au ${dateLongue(g.jusquau)}.`],
      };
    case 'fiche_au_n2':
      return {
        objet: `Fiche d’évaluation de ${g.agent} à commenter`,
        titre: 'Fiche transmise pour commentaire',
        texte: `${g.n1} vous a transmis la fiche d’évaluation de ${g.agent}, validée par l’agent et par le N+1. Ajoutez vos commentaires si vous le souhaitez, puis transmettez-la à la DCH.`,
        chemin: `${CAMPAGNE}/n2/${g.agentId}`,
        apres: [],
      };
    case 'evaluation_validee':
      return {
        objet: `${g.agent} a validé son évaluation`,
        titre: 'Évaluation validée',
        texte: `${g.agent} a validé son évaluation. ${APRES_LA_VALIDATION[g.suite]}`,
        chemin: `${CAMPAGNE}/equipe/${g.agentId}`,
        apres: [],
      };
    case 'commentaires_du_n2':
      return {
        objet: `${g.n2} a transmis la fiche de ${g.agent} à la DCH`,
        titre: 'Fiche transmise à la DCH',
        texte: `${g.n2} a transmis la fiche d’évaluation de ${g.agent} à la DCH, ${
          g.avecCommentaires ? 'avec ses commentaires' : 'sans commentaire'
        }. Sa version finale se consulte sur la plateforme.`,
        chemin: `${CAMPAGNE}/equipe/${g.agentId}`,
        apres: [],
      };
    case 'objectifs_corriges':
      return {
        objet: 'Vos objectifs de l’année ont été corrigés',
        titre: 'Objectifs corrigés',
        texte: g.rendue
          ? `La DCH a corrigé vos objectifs de l’année. Votre auto-évaluation vous revient, toutes vos réponses gardées : notez ${
              g.aNoter > 1 ? `les ${g.aNoter} nouveaux objectifs` : 'le nouvel objectif'
            }, puis transmettez-la à nouveau à votre N+1.`
          : `La DCH a corrigé vos objectifs de l’année : votre auto-évaluation en cours les reprend. ${
              g.aNoter > 1
                ? `${g.aNoter} objectifs sont à noter`
                : g.aNoter === 1
                  ? 'Un objectif est à noter'
                  : 'Tous vos objectifs sont notés'
            } avant de la transmettre à votre N+1.`,
        chemin: `${CAMPAGNE}/auto-evaluation`,
        apres: [`Vous pouvez la compléter jusqu’au ${dateLongue(g.jusquau)}.`],
      };
  }
}

/**
 * La page d'une étape sur la plateforme : la notification de la cloche, qui
 * reprend l'objet du courriel, y mène (ADR-0373).
 */
export function pageDeLEtape(g: EtapeDeLaCampagne): string {
  return etapeDeLaCampagne(g).chemin;
}

/** Avant l'adresse du site, dans les courriels de la campagne. */
const SUR_LA_PLATEFORME = 'Rendez-vous sur la plateforme :';

/** Le courriel d'une étape de la campagne : la phrase, puis l'adresse du site en toutes lettres. */
function courrielDeLEtape(g: EtapeDeLaCampagne, rendu: Rendu): ContenuCourriel {
  const e = etapeDeLaCampagne(g);
  const hote = enToutesLettres(rendu.portail);
  const bonjour = `Bonjour ${g.prenom},`;
  return {
    subject: e.objet,
    text: [
      bonjour,
      '',
      e.texte,
      '',
      `${SUR_LA_PLATEFORME} ${hote}`,
      ...e.apres.flatMap((l) => ['', l]),
    ].join('\n'),
    html: page(rendu, {
      organisation: g.organisation,
      apercu: e.texte,
      surtitre: `${SURTITRES[g.nom]} ${g.annee}`,
      salutation: bonjour,
      titre: e.titre,
      texte: e.texte,
      adresse: { avant: SUR_LA_PLATEFORME, hote },
      apres: e.apres,
    }),
  };
}

/**
 * Le refus d'une candidature : remercier, dire la décision sans détour, ne
 * pas fermer la porte. Aucun lien : le candidat n'a pas de compte, et rien
 * ne l'attend ailleurs.
 */
function lettreDeRefus(g: LettreAuCandidat): string[] {
  return [
    `Nous vous remercions de l’intérêt que vous portez à ${g.organisation} et du temps que vous avez consacré à votre candidature ${auPoste(g.poste)}.`,
    'Votre dossier a été étudié avec attention. Nous sommes toutefois au regret de vous informer qu’il n’a pas été retenu, votre profil ne correspondant pas entièrement aux critères recherchés pour ce poste.',
    'Cette décision ne remet en cause ni vos compétences ni votre parcours. Nous vous invitons à consulter nos prochaines offres et à y postuler si elles correspondent à votre projet.',
    'Nous vous souhaitons pleine réussite dans la suite de vos démarches.',
  ];
}

/**
 * L'accusé de réception : le dossier est arrivé, il sera étudié, la réponse
 * viendra par courriel (refus, cf. lettreDeRefus, ou suite du recrutement).
 */
function lettreDAccuse(g: LettreAuCandidat): string[] {
  return [
    `Nous accusons bonne réception de votre candidature ${auPoste(g.poste)} et vous remercions de l’intérêt que vous portez à ${g.organisation}.`,
    'Votre dossier va être étudié avec attention par la Direction du Capital Humain. Nous reviendrons vers vous par courriel dès que son examen sera terminé.',
  ];
}

type LettreAuCandidat = Extract<Gabarit, { nom: 'accuse_candidature' | 'refus_candidature' }>;

const SIGNATURE_DCH = ['Cordialement,', 'La Direction du Capital Humain'];

/**
 * La salutation d'un candidat. Le formulaire de candidature est ouvert à
 * tous : un prénom s'y écrit en lettres, avec un trait d'union ou une
 * apostrophe ; un lien ou une adresse tapés à sa place ne partent pas dans
 * un courriel signé de la DCH, la salutation reste « Bonjour, » (ADR-0290).
 */
const bonjourAuCandidat = (prenom: string) =>
  /^[\p{L}\p{M}][\p{L}\p{M}'’-]{0,39}$/u.test(prenom) ? `Bonjour ${prenom},` : 'Bonjour,';

/** Le lien « mot de passe oublié » vaut une heure (cf. REINITIALISATION_TTL_MINUTES). */
const APRES_REINITIALISATION = [
  'Ce lien est personnel et valable une heure.',
  'Si vous n’avez rien demandé, ignorez ce courriel : votre mot de passe restera inchangé.',
];

/**
 * Sous le code de connexion. Sa durée n'y est pas : il vaut tant que dure la
 * connexion qui l'a demandé, une heure au plus, moins pour un code redemandé.
 */
const APRES_LE_CODE = [
  'Ne le communiquez à personne.',
  'Si vous n’avez rien demandé, ignorez ce message.',
];

/** L'invitation selon qui la reçoit : un nouveau compte, un retour, un compte en service. */
const ACCUEILS = {
  nouveau: {
    titre: 'Bienvenue',
    accroche: 'La DCH vous invite à activer votre compte.',
    apercu: 'Choisissez votre mot de passe pour accéder au portail RH.',
    consigne: 'Pour choisir votre mot de passe',
    bouton: 'Choisir mon mot de passe',
  },
  retour: {
    titre: 'Bon retour',
    accroche: 'La DCH vous invite à réactiver votre compte.',
    apercu: 'Choisissez un nouveau mot de passe pour retrouver votre compte.',
    consigne: 'Pour choisir votre nouveau mot de passe',
    bouton: 'Choisir mon mot de passe',
  },
  compte: {
    titre: 'Bienvenue',
    accroche: 'La DCH vous invite à relier votre compte.',
    apercu: 'Reliez votre compte à votre dossier sur le portail RH.',
    consigne: 'Pour relier votre compte',
    bouton: 'Relier mon compte',
  },
} as const;

/** Sous chaque courriel : personne ne lit les réponses (cf. transports.ts). */
export const SANS_REPONSE = 'Message automatique, merci de ne pas y répondre.';

export function composer(g: Gabarit, rendu: Rendu): ContenuCourriel {
  const c = corps(g, rendu);
  return { ...c, text: `${c.text}\n\n${SANS_REPONSE}` };
}

function corps(g: Gabarit, rendu: Rendu): ContenuCourriel {
  const subject = objetDe(g);
  if (g.nom === 'invitation') {
    const jusquau = dateLongue(g.expireLe);
    const a = ACCUEILS[g.accueil ?? 'nouveau'];
    const accroche = a.accroche;
    return {
      subject,
      text: [
        `Bonjour ${g.prenom},`,
        '',
        accroche,
        '',
        `${a.consigne}, ouvrez ce lien :`,
        g.lien,
        '',
        `Ce lien est personnel et valable jusqu’au ${jusquau}.`,
        'Si vous n’attendiez pas ce courriel, ignorez-le.',
      ].join('\n'),
      html: page(rendu, {
        organisation: g.organisation,
        apercu: a.apercu,
        surtitre: SURTITRES.invitation,
        titre: `${a.titre}, ${g.prenom}`,
        texte: accroche,
        bouton: { libelle: a.bouton, lien: g.lien },
        apres: [
          `Ce lien est personnel et valable jusqu’au ${jusquau}.`,
          'Si vous n’attendiez pas ce courriel, ignorez-le.',
        ],
      }),
    };
  }
  if (g.nom === 'refus_candidature' || g.nom === 'accuse_candidature') {
    const lettre = g.nom === 'refus_candidature' ? lettreDeRefus(g) : lettreDAccuse(g);
    const reference = g.reference ? `Référence de l’offre : ${g.reference}` : null;
    const bonjour = bonjourAuCandidat(g.prenom);
    return {
      subject,
      text: [
        bonjour,
        '',
        ...lettre.flatMap((p) => [p, '']),
        ...SIGNATURE_DCH,
        ...(reference ? ['', reference] : []),
      ].join('\n'),
      html: page(rendu, {
        organisation: g.organisation,
        apercu: lettre[0]!,
        surtitre: SURTITRES[g.nom],
        titre: g.nom === 'refus_candidature' ? 'Votre candidature' : 'Candidature reçue',
        sousTitre: g.poste,
        ...(g.reference ? { reference: g.reference } : {}),
        lettre: {
          paragraphes: [bonjour, ...lettre],
          signature: SIGNATURE_DCH,
        },
        apres: [],
      }),
    };
  }
  if (g.nom === 'code_connexion') {
    // Ni bouton ni lien : le code se recopie dans la page restée ouverte.
    return {
      subject,
      text: [
        `Bonjour ${g.prenom},`,
        '',
        `Votre code de vérification : ${g.code}`,
        '',
        ...APRES_LE_CODE,
      ].join('\n'),
      html: page(rendu, {
        organisation: g.organisation,
        apercu: 'Ouvrez ce message pour lire votre code.',
        surtitre: SURTITRES.code_connexion,
        salutation: `Bonjour ${g.prenom},`,
        titre: 'Votre code de vérification',
        code: g.code,
        apres: APRES_LE_CODE,
      }),
    };
  }
  if (g.nom !== 'notification' && g.nom !== 'reinitialisation') return courrielDeLEtape(g, rendu);
  if (g.nom === 'reinitialisation') {
    return {
      subject,
      text: [
        `Bonjour ${g.prenom},`,
        '',
        'Pour choisir votre nouveau mot de passe, ouvrez ce lien :',
        g.lien,
        '',
        ...APRES_REINITIALISATION,
      ].join('\n'),
      html: page(rendu, {
        organisation: g.organisation,
        apercu: 'Choisissez votre nouveau mot de passe.',
        surtitre: SURTITRES.reinitialisation,
        salutation: `Bonjour ${g.prenom},`,
        titre: 'Mot de passe oublié',
        texte: 'Choisissez votre nouveau mot de passe.',
        bouton: { libelle: 'Choisir mon mot de passe', lien: g.lien },
        apres: APRES_REINITIALISATION,
      }),
    };
  }
  const hote = enToutesLettres(rendu.portail);
  return {
    subject,
    text: [
      `Bonjour ${g.prenom},`,
      '',
      g.titre,
      '',
      `${SUR_LE_PORTAIL} ${hote}`,
      '',
      `${REGLAGES_DES_NOTIFICATIONS} ${hote}/notifications`,
    ].join('\n'),
    html: page(rendu, {
      organisation: g.organisation,
      apercu: g.titre,
      surtitre: SURTITRES.notification,
      salutation: `Bonjour ${g.prenom},`,
      titre: g.titre,
      adresse: { avant: SUR_LE_PORTAIL, hote },
      apres: [],
      reglages: true,
    }),
  };
}

/** Avant l'adresse du site, dans une notification de la plateforme complète. */
const SUR_LE_PORTAIL = 'Rendez-vous sur le portail RH :';
/** Dans le pied d'une notification : où elle se règle, en toutes lettres. */
const REGLAGES_DES_NOTIFICATIONS = 'Vos notifications se règlent sur';

/** Ce que la page d'un courriel porte. Tout ce qui vient de dehors y est échappé. */
interface Page {
  organisation: string;
  /** L'aperçu que la boîte de réception montre sous l'objet. */
  apercu: string;
  /** Au-dessus du titre, en capitales orange : ce dont parle le courriel. */
  surtitre: string;
  salutation?: string;
  titre: string;
  /** Sous le titre : le poste d'une candidature. */
  sousTitre?: string;
  /** Après le sous-titre, d'un seul tenant : « OFF-2026-001 » ne se coupe pas. */
  reference?: string;
  /** Sous le filet orange : la phrase qui dit la chose. */
  texte?: string;
  /**
   * Le seul lien du courriel, en bouton : celui qui porte un jeton
   * (l'invitation, le mot de passe oublié). Ailleurs, l'adresse en toutes
   * lettres (ADR-0410).
   */
  bouton?: { libelle: string; lien: string };
  /** L'adresse du site, en toutes lettres, qu'un clic sélectionne en entier. */
  adresse?: { avant: string; hote: string };
  /** Un courrier en toutes lettres, sous le filet orange. */
  lettre?: { paragraphes: string[]; signature: string[] };
  /** Un code à recopier, en grand, qu'un clic sélectionne en entier. */
  code?: string;
  apres: string[];
  /** Où se règlent les notifications, dans le pied, en toutes lettres. */
  reglages?: boolean;
}

/** Le style d'un texte, dans les polices du système. */
const enTexte = (taille: number, couleur: string, interligne: string, extra = '') =>
  `font-family:${TEXTE};font-size:${taille}px;line-height:${interligne};color:${couleur};mso-line-height-rule:exactly;${extra}`;

/**
 * Une rangée vide de `hauteur` pixels : Outlook ignore les marges d'un
 * tableau, pas la hauteur d'une cellule.
 */
const espace = (hauteur: number) =>
  `<tr><td height="${hauteur}" style="height:${hauteur}px;line-height:${hauteur}px;font-size:0">&nbsp;</td></tr>`;

/** Un trait plein, en tableau : Outlook ne connaît pas les autres. */
const trait = (largeur: string, hauteur: number, couleur: string, espaceAvant = 0) =>
  `<table role="presentation" width="${largeur}" cellpadding="0" cellspacing="0" border="0" style="width:${largeur === '100%' ? '100%' : `${largeur}px`}">${espaceAvant ? espace(espaceAvant) : ''}<tr><td height="${hauteur}" bgcolor="${couleur}" style="height:${hauteur}px;line-height:${hauteur}px;font-size:0;background-color:${couleur};border-radius:${hauteur > 1 ? 2 : 0}px">&nbsp;</td></tr></table>`;

/**
 * La page : la feuille blanche, son en-tête, le message, puis le pied. Les
 * classes ne servent qu'aux messageries qui lisent les styles de l'en-tête :
 * le petit écran, le thème sombre.
 */
function page(rendu: Rendu, o: Page): string {
  const annee = rendu.annee ?? new Date().getFullYear();
  const lien = o.bouton ? echapper(o.bouton.lien) : '';
  const libelle = o.bouton ? enClair(o.bouton.libelle) : '';

  // Le nom de l'organisation tient lieu de logo : aucune image (ADR-0410).
  const nom = `<div style="font-family:${ETROITE};font-size:26px;line-height:44px;font-weight:700;color:${BLEU};letter-spacing:0.02em;mso-line-height-rule:exactly">${echapper(o.organisation.toUpperCase())}</div>`;

  const titre = `<h1 class="titre" style="margin:0;${enTexte(26, ANTHRACITE, '33px', 'font-weight:700;letter-spacing:-0.01em;text-wrap:balance')}">${enClair(o.titre)}</h1>`;

  const sousTitre = o.sousTitre
    ? `<p style="margin:8px 0 0;${enTexte(15, ARDOISE, '24px', 'font-weight:600')}">${enClair(o.sousTitre)}${o.reference ? ` · <span style="white-space:nowrap">${echapper(o.reference)}</span>` : ''}</p>`
    : '';

  const paragraphe = (texte: string, marge: number) =>
    `<p style="margin:${marge}px 0 0;${enTexte(15, ARDOISE, '25px')}">${enClair(texte)}</p>`;

  const lettre = o.lettre
    ? [
        ...o.lettre.paragraphes.map((p, i) => paragraphe(p, i === 0 ? 24 : 14)),
        `<p style="margin:24px 0 0;${enTexte(15, ARDOISE, '25px')}">${o.lettre.signature
          .map((ligne, i, tout) =>
            i === tout.length - 1
              ? `<span style="font-weight:700;color:${ANTHRACITE}">${enClair(ligne)}</span>`
              : enClair(ligne),
          )
          .join('<br>')}</p>`,
      ].join('\n')
    : '';

  // Outlook sur Windows dessine le bouton en VML, arrondi, à sa largeur
  // estimée ; les autres messageries, un lien aux coins de 8 px.
  const largeurVml = Math.round((o.bouton?.libelle.length ?? 0) * 8.4 + 56);
  const bouton = !o.bouton
    ? ''
    : `<table role="presentation" class="bouton" cellpadding="0" cellspacing="0" border="0" style="margin:0"><tr><td style="padding-top:30px">
<!--[if mso]>
<v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${lien}" style="height:48px;v-text-anchor:middle;width:${largeurVml}px;" arcsize="17%" stroke="f" fillcolor="${BLEU}"><w:anchorlock/><center style="color:#ffffff;font-family:'Segoe UI',Arial,sans-serif;font-size:15px;font-weight:bold;">${libelle}</center></v:roundrect>
<![endif]--><!--[if !mso]><!-->
<table role="presentation" class="bouton" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="${BLEU}" style="background-color:${BLEU};border-radius:8px">
<a href="${lien}" target="_blank" style="display:inline-block;padding:14px 28px;border-radius:8px;${enTexte(15, '#ffffff', '20px', 'font-weight:700;text-decoration:none;text-align:center')}">${libelle}</a>
</td></tr></table>
<!--<![endif]-->
</td></tr></table>`;

  // Un courriel n'exécute aucun script : pas de bouton « Copier ». Un clic
  // sélectionne le code entier, là où la messagerie le permet.
  const encadre = (contenu: string, avant: number, marges: string) =>
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate">${espace(avant)}<tr><td align="center" bgcolor="${FOND}" style="background-color:${FOND};border:1px solid ${FILET};border-radius:8px;padding:${marges}">
${contenu}
</td></tr></table>`;

  const code = o.code
    ? encadre(
        `<span style="${enTexte(34, BLEU, '42px', 'font-weight:700;letter-spacing:10px;margin-right:-10px;font-variant-numeric:tabular-nums;-webkit-user-select:all;user-select:all')}">${echapper(o.code)}</span>`,
        26,
        '22px 12px',
      )
    : '';

  // L'adresse du site, sans lien : le service d'envoi n'a rien à réécrire.
  const adresse = o.adresse
    ? `${paragraphe(o.adresse.avant, 26)}
${encadre(
  `<span style="${enTexte(20, BLEU, '26px', 'font-weight:700;letter-spacing:0.01em;-webkit-user-select:all;user-select:all')}">${echapper(o.adresse.hote)}</span>`,
  12,
  '16px 12px',
)}`
    : '';

  const apres = o.apres.length
    ? `<p style="margin:22px 0 0;${enTexte(13, ARDOISE, '21px')}">${o.apres.map(enClair).join('<br>')}</p>`
    : '';

  // Pour qui ne peut pas cliquer sur le bouton : le même lien, à copier.
  const secours = o.bouton
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${espace(30)}<tr><td style="border-top:1px solid ${FILET};padding-top:18px;${enTexte(12.5, ARDOISE, '20px')}">
${enClair('Le bouton ne fonctionne pas ? Copiez ce')} <a href="${lien}" target="_blank" style="color:${BLEU};font-weight:700;text-decoration:none">lien</a>.
</td></tr></table>`
    : '';

  const reglages = o.reglages
    ? `<br>${enClair(REGLAGES_DES_NOTIFICATIONS)} ${echapper(enToutesLettres(rendu.portail))}/notifications.`
    : '';

  const html = `<!doctype html>
<html lang="fr" dir="ltr" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${echapper(o.titre)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<style>
:root{color-scheme:light dark;supported-color-schemes:light dark}
body{margin:0;padding:0;width:100%;word-spacing:normal;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}
table,td{border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt}
a{text-decoration:none}
@media (max-width:620px){
.cadre{padding:12px 10px 28px !important}
.marge{padding-left:24px !important;padding-right:24px !important}
.colonne{display:block !important;width:100% !important;text-align:left !important}
.service{padding:4px 0 0 !important}
.titre{font-size:23px !important;line-height:30px !important}
.bouton{width:100% !important}
.bouton a{display:block !important}
}
@media (prefers-color-scheme:dark){
.fond{background-color:#0f1722 !important}
.pied{color:#93a3b4 !important}
}
</style>
<!--[if mso]><style>body,table,td,p,a,h1,span,div{font-family:'Segoe UI',Arial,sans-serif !important}</style><![endif]-->
</head>
<body class="fond" style="margin:0;padding:0;background-color:${FOND};word-spacing:normal">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">${enClair(o.apercu)}${'&#847;&zwnj;&nbsp;'.repeat(60)}</div>
<div role="article" aria-roledescription="email" aria-label="${echapper(o.titre)}" lang="fr" dir="ltr">
<table role="presentation" class="fond" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${FOND}" style="background-color:${FOND}">
<tr><td align="center" class="cadre" style="padding:40px 16px 32px">
<!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" class="feuille" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="width:100%;max-width:600px;background-color:#ffffff;border-radius:8px;box-shadow:0 1px 2px rgba(16,40,72,0.05),0 18px 40px -22px rgba(16,40,72,0.3)">
<tr><td class="marge" style="padding:28px 48px 0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td class="colonne" valign="middle" align="left">${nom}</td>
<td class="colonne service" valign="middle" align="right" style="padding-left:16px;font-family:${ETROITE};font-size:13px;line-height:18px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:${BLEU};white-space:nowrap;mso-line-height-rule:exactly">Direction du Capital Humain</td>
</tr></table>
</td></tr>
<tr><td class="marge" style="padding:20px 48px 0">${trait('100%', 1, FILET)}</td></tr>
<tr><td class="marge" align="left" style="padding:36px 48px 40px;text-align:left">
<p style="margin:0 0 14px;${enTexte(12, ORANGE_TEXTE, '16px', 'font-weight:600;letter-spacing:0.16em;text-transform:uppercase')}">${enClair(o.surtitre)}</p>
${o.salutation ? `<p style="margin:0 0 6px;${enTexte(15, ARDOISE, '24px')}">${enClair(o.salutation)}</p>` : ''}
${titre}
${sousTitre}
${trait('40', 3, ORANGE, 20)}
${o.texte ? paragraphe(o.texte, 22) : ''}
${lettre}
${code}
${adresse}
${bouton}
${apres}
${secours}
</td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
<tr><td class="marge pied" align="center" style="padding:22px 48px 0;${enTexte(12, ARDOISE, '20px', 'text-align:center')}">
© ${annee} APIX S.A · DCH. Tous droits réservés.<br>
${enClair(SANS_REPONSE)}${reglages}
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</div>
</body>
</html>`;
  // Les parties absentes laissent des lignes vides : la page n'en garde aucune.
  return html.replace(/\n{2,}/g, '\n');
}

/**
 * La fiche d'entretien annuel d'évaluation, en PDF (ADR-0205, ADR-0208).
 *
 * Ce qui compte : la version de l'agent ne porte jamais la partie réservée
 * à la hiérarchie ; chaque page porte l'en-tête du modèle de la DCH ; le
 * texte est celui de la grille corrigée ; le management ne vaut que pour le
 * personnel cadre ; le noir, avec le bleu et l'orange de l'APIX par touches ;
 * les textes au plus long tiennent, sur autant de pages qu'il faut. La fiche
 * vierge porte toutes les sections, et rien n'y est rempli.
 */
import PDFDocument from 'pdfkit';
import { describe, expect, it, vi } from 'vitest';
import {
  appreciationDuN1Schema,
  arrondiPossible,
  autoEvaluationSchema,
  autoEvaluationVide,
  avecSonArrondi,
  ceQuiManqueALAutoEvaluation,
  ceQuiManqueALaPartieReservee,
  ceQuiManqueALaTransmission,
  ceQuiManqueALEvaluationDuN1,
  COMPETENCES,
  competencesDe,
  evaluationDuN1Schema,
  faitUnePhrase,
  LONGUEURS_DE_LA_FICHE,
  longueurDUneReponse,
  MAXIMUMS_DE_LA_FICHE,
  evaluationDuN1Vide,
  LIBELLE_DE_LA_NOTE_DES_COMPETENCES,
  moyenneDesNotes,
  moyenneEnChiffres,
  NOTE_SUR,
  NOTES_D_ATTEINTE,
  noteDeLAgent,
  noteDesCompetences,
  noteObtenue,
  objectifEvalueSchema,
  pointsDuBilan,
  poidsDeLaNote,
  POINTS_DU_NIVEAU,
  releveDesCompetences,
  releveDesObjectifs,
  reponsesObligatoiresDeLAuto,
  UNE_PHRASE,
  type CleDeCompetence,
  type Competence,
  type EvaluationDuN1,
  type Niveau,
  type PartieReservee,
} from '@teranga/contracts';
import {
  ficheDEntretienPdf,
  ficheDeLAgentPdf,
  ficheViergePdf,
  initiales,
  typographie,
  type DonneesDeLaFiche,
} from '../src/modules/entretiens/fiche-pdf';
import { ficheExemple } from './fiche-exemple';
import { couleursDe, policesDe } from './lecture-pdf';

/** Le noir du texte, le blanc des cases cochées, le bleu et l'orange de l'APIX. */
const COULEURS = ['#111111', '#ffffff', '#004f91', '#b14600'];

/** Le PDF, et tout ce que la fiche y a écrit, appel après appel de pdfkit. */
async function capter(fabriquer: () => Promise<Buffer>) {
  const espion = vi.spyOn(PDFDocument.prototype, 'text');
  try {
    const pdf = await fabriquer();
    const textes = espion.mock.calls.map((appel) => String(appel[0]));
    // `suite` : les morceaux écrits l'un après l'autre, comme « Page », « 2 », « sur », « 10 ».
    return { pdf, textes, tout: textes.join('\n'), suite: textes.join('') };
  } finally {
    espion.mockRestore();
  }
}

/** Chaque texte écrit, avec le numéro de sa page : les pages ajoutées avant lui, plus une. */
async function pagesDesTextes(fabriquer: () => Promise<Buffer>) {
  const texte = vi.spyOn(PDFDocument.prototype, 'text');
  const page = vi.spyOn(PDFDocument.prototype, 'addPage');
  try {
    await fabriquer();
    const sauts = page.mock.invocationCallOrder;
    return texte.mock.calls.map((appel, i) => ({
      texte: String(appel[0]),
      page: sauts.filter((o) => o < texte.mock.invocationCallOrder[i]!).length,
    }));
  } finally {
    texte.mockRestore();
    page.mockRestore();
  }
}

const imprimer = (d: DonneesDeLaFiche) => capter(() => ficheDEntretienPdf(d));
const imprimerLaVierge = () => capter(() => ficheViergePdf(2026));

const pagesDe = (pdf: Buffer) => (pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length;
const italiennesDe = (pdf: Buffer) =>
  (pdf.toString('latin1').match(/\/MediaBox \[0 0 841\.89 595\.28\]/g) ?? []).length;

describe('la fiche en PDF', () => {
  it('n’a plus de pied de page : les mentions de la société ne s’impriment plus (ADR-0337)', async () => {
    for (const { tout } of [
      await imprimer(ficheExemple()),
      await capter(() => ficheDeLAgentPdf(ficheExemple())),
      await imprimerLaVierge(),
    ]) {
      expect(tout).not.toMatch(/RCCM|Société Anonyme|investinsenegal/);
    }
  });

  it('un agent d’un projet : sa direction et son projet, sans département ni service (ADR-0366)', async () => {
    // L'exemple : une direction et un département, sans service ; la fiche
    // n'imprime que les lignes que le dossier renseigne.
    const d = ficheExemple();
    expect((await imprimer(d)).textes).toEqual(
      expect.arrayContaining(['Direction', 'Département']),
    );
    const projet = await imprimer({
      ...d,
      agent: { ...d.agent, departement: 'Département Études', service: null, projet: 'PPS' },
    });
    expect(projet.textes).toEqual(expect.arrayContaining(['Direction', 'Projet', 'PPS']));
    expect(projet.textes).not.toContain('Département');
    expect(projet.textes).not.toContain('Service');
    expect(projet.textes).not.toContain('Département Études');
  });

  it('la version de l’agent s’arrête à la validation ; la complète porte la partie réservée', async () => {
    const agent = await imprimer(ficheExemple({ reservee: null }));
    expect(agent.tout).toContain('VALIDATION ET SUIVI');
    expect(agent.tout).not.toContain('PARTIE STRICTEMENT RÉSERVÉE À LA HIÉRARCHIE');
    expect(agent.tout).not.toContain('Fort potentiel');
    expect(agent.tout).not.toContain('Avis conforme');

    const complete = await imprimer(ficheExemple());
    expect(complete.tout).toContain('PARTIE STRICTEMENT RÉSERVÉE À LA HIÉRARCHIE');
    expect(complete.tout).toContain('Fort potentiel. À accompagner');
    expect(complete.tout).toContain('Avis conforme à celui du N+1.');
    // La partie réservée commence sur sa propre page : elle se détache.
    expect(pagesDe(complete.pdf)).toBe(pagesDe(agent.pdf) + 1);
  });

  it('la partie de l’agent seule : sa grille, ni le N+1, ni les validations (ADR-0241, ADR-0297)', async () => {
    const agent = await capter(() => ficheDeLAgentPdf(ficheExemple()));
    const complete = await imprimer(ficheExemple());
    // L'auto-évaluation d'un objectif, ses résultats obtenus, et les souhaits.
    expect(agent.tout).toContain('Quatre tableaux publiés, en moyenne 9');
    expect(agent.tout).toContain('Évoluer vers la gestion de projets');
    // Sa grille des compétences, à la première personne, sans colonne du N+1.
    expect(agent.textes).toContain('ÉVALUATION DES COMPÉTENCES ET DES PERFORMANCES');
    expect(agent.tout).toContain('Je maîtrise parfaitement mon travail.');
    expect(agent.tout).not.toContain('Maîtrise parfaitement son travail.');
    // Rien de ce que remplit le N+1.
    expect(agent.tout).not.toContain('Résultat remarquable, salué par la Direction générale.');
    expect(agent.tout).not.toContain('VALIDATION ET SUIVI');
    expect(agent.tout).not.toContain('PARTIE STRICTEMENT RÉSERVÉE À LA HIÉRARCHIE');
    expect(pagesDe(agent.pdf)).toBeLessThan(pagesDe(complete.pdf));
  });

  it('sans objectif, la mention seule (ADR-0244)', async () => {
    const sans = await imprimer(ficheExemple({ objectifs: [] }));
    expect(sans.tout).toContain('Aucun objectif n’a été fixé pour cette année.');
    expect(sans.textes).not.toContain('OBJECTIF 1');
    const agent = await capter(() => ficheDeLAgentPdf(ficheExemple({ objectifs: [] })));
    expect(agent.tout).toContain('Aucun objectif n’a été fixé pour cette année.');
  });

  it('l’agent sans commentaire sur ses objectifs ; le N+1 garde le sien (ADR-0339)', async () => {
    const d = ficheExemple();
    const fois = (textes: string[]) => textes.filter((x) => x === 'Commentaire').length;
    // Un commentaire par objectif, celui du N+1 : trois objectifs, trois commentaires.
    expect(fois((await imprimer(d)).textes)).toBe(d.objectifs.length);
    expect(fois((await capter(() => ficheDeLAgentPdf(d))).textes)).toBe(0);
    expect(fois((await imprimerLaVierge()).textes)).toBe(3);
    expect((await imprimer(d)).tout).toContain(
      d.evaluation.objectifs[d.objectifs[0]!.id]!.commentaire,
    );
  });

  it('ni échelle ni indicateurs, sur la fiche remplie comme sur la vierge (ADR-0324)', async () => {
    for (const { textes, tout } of [
      await imprimer(ficheExemple()),
      await capter(() => ficheDeLAgentPdf(ficheExemple())),
      await imprimerLaVierge(),
    ]) {
      expect(textes).not.toContain('ÉCHELLE');
      expect(tout).not.toContain('Indicateurs');
      expect(tout).not.toContain('résultats excellents');
    }
  });

  it('les indicateurs écrits avant restent en base, la lecture les laisse de côté (ADR-0325)', () => {
    const o = ficheExemple().objectifs[0]!;
    const enBase = { ...o, indicateurs: 'Quatre tableaux publiés dans les délais' };
    expect(objectifEvalueSchema.parse(enBase)).toEqual(o);
  });

  it('les besoins en formation : la formation souhaitée, sans justification (ADR-0357)', async () => {
    // Une justification écrite avant reste en base ; la lecture la laisse de côté.
    const formations = ficheExemple().evaluation.formations;
    const enBase = formations.map((x) => ({ ...x, justification: 'Écrite avant la règle.' }));
    expect(evaluationDuN1Schema.shape.formations.parse(enBase)).toEqual(formations);
    for (const { textes, tout } of [await imprimer(ficheExemple()), await imprimerLaVierge()]) {
      expect(textes).toContain('FORMATION SOUHAITÉE');
      expect(tout).not.toContain('LIEN AVEC LE POSTE');
    }
    expect((await imprimer(ficheExemple())).textes).toContain('Prise de parole en public');
  });

  it('la partie réservée s’arrête aux commentaires du N+2, sans section 8.4 (ADR-0283)', async () => {
    for (const { textes, tout } of [await imprimer(ficheExemple()), await imprimerLaVierge()]) {
      expect(textes).toContain('8.3');
      expect(textes).not.toContain('8.4');
      expect(tout).not.toContain('autres niveaux hiérarchiques');
      // La diffusion suit les commentaires du N+2.
      expect(tout).toContain('copie 2 au N+2, selon le circuit de validation.');
    }
  });

  it('tire les points forts et les points faibles de la grille des compétences (ADR-0292)', async () => {
    const base = ficheExemple();
    const d = ficheExemple({
      evaluation: {
        ...base.evaluation,
        competences: {
          ...base.evaluation.competences,
          responsabilite: 'A',
          qualite: 'C',
          assiduite: 'D',
          equipe: 'B',
        },
      },
    });
    const { textes, tout } = await imprimer(d);
    /** Une phrase de la grille : une fois dans la grille, une fois de plus dans le bilan. */
    const fois = (phrase: string) => textes.filter((t) => t === typographie(phrase)).length;
    // Le niveau A : un point fort.
    expect(fois('Assume pleinement ses responsabilités, grande fiabilité.')).toBe(2);
    // Les niveaux C et D : un point faible.
    expect(fois('Travail à peine satisfaisant, souvent repris.')).toBe(2);
    expect(fois('Beaucoup d’absences et de retards, ne se consacre jamais à son travail.')).toBe(2);
    // Le niveau B ne donne rien, ni les niveaux qui ne sont pas choisis.
    expect(fois('Collabore bien avec ses collègues et sa hiérarchie.')).toBe(1);
    expect(fois('Travail irréprochable et constant.')).toBe(1);
    expect(textes).toEqual(expect.arrayContaining(['Points forts', 'Points faibles']));
    // Ni axes de développement ni plan d'action ; la partie 5 a son nouveau titre.
    expect(tout).not.toContain('Axes de développement');
    expect(tout).not.toContain('Plan d’action');
    expect(tout).toContain('BESOINS EN FORMATION');
    expect(tout).not.toContain('Besoins et projets');
  });

  it('sans niveau A, ni C ou D, le bilan dit « Néant » (ADR-0292)', async () => {
    const base = ficheExemple();
    const toutB = Object.fromEntries(
      Object.keys(base.evaluation.competences).map((cle) => [cle, 'B']),
    );
    const { textes } = await imprimer(
      ficheExemple({ evaluation: { ...base.evaluation, competences: toutB } }),
    );
    const debut = textes.indexOf('Points forts');
    expect(textes.slice(debut, debut + 4)).toEqual([
      'Points forts',
      'Néant',
      'Points faibles',
      'Néant',
    ]);
  });

  it('la partie 4 : « Synthèse de l’évaluation », le bilan global sans numéro (ADR-0293)', async () => {
    for (const { textes, tout } of [await imprimer(ficheExemple()), await imprimerLaVierge()]) {
      expect(tout).toContain('SYNTHÈSE DE L’ÉVALUATION');
      expect(tout).not.toContain('AXES D’AMÉLIORATION');
      expect(textes).toContain('Bilan global');
      expect(textes).not.toContain('4.1');
    }
  });

  it('section 7 : la réponse de l’agent avant les signatures, ou rien avant la validation (ADR-0294)', async () => {
    const question = 'Souhaitez-vous ajouter des commentaires à votre évaluation ?';
    const commentaire =
      'Le troisième objectif dépendait de la validation du cahier des charges, arrivée en octobre : le retard ne tient pas à mon travail.';
    // Oui : la question, « Oui », puis le texte.
    const oui = await imprimer(ficheExemple());
    const i = oui.textes.indexOf(typographie(question));
    expect(i).toBeGreaterThan(oui.textes.indexOf('VALIDATION ET SUIVI'));
    expect(oui.textes.slice(i + 1, i + 3)).toEqual(['Oui', typographie(commentaire)]);
    expect(i).toBeLessThan(oui.textes.indexOf('Agent (N)'));
    // Non : la question et « Non ».
    const non = await imprimer(
      ficheExemple({ commentairesDeLAgent: { aDesCommentaires: false, commentaires: '' } }),
    );
    const j = non.textes.indexOf(typographie(question));
    expect(non.textes[j + 1]).toBe('Non');
    // Avant la validation, ou validée avant la question : rien.
    const avant = await imprimer(ficheExemple({ commentairesDeLAgent: null }));
    expect(avant.tout).not.toContain('commentaires à votre évaluation');
    // La fiche vierge laisse la place d'y répondre.
    const vierge = await imprimerLaVierge();
    expect(vierge.textes).toContain(typographie(question));
  });

  it('imprime les autres réalisations en puces (ADR-0261)', async () => {
    const base = ficheExemple();
    const puces = async (autresRealisations: string) => {
      const espion = vi.spyOn(PDFDocument.prototype, 'circle');
      try {
        await ficheDEntretienPdf(ficheExemple({ auto: { ...base.auto, autresRealisations } }));
        return espion.mock.calls.length;
      } finally {
        espion.mockRestore();
      }
    };
    // Une ligne, une puce, écrite avec un tiret ou non.
    const sansTiret = await puces('Forum de juin\nDeux notes de conjoncture');
    expect(sansTiret).toBe(await puces('- Forum de juin\n- Deux notes de conjoncture'));
    expect(sansTiret - (await puces(''))).toBe(2);
  });

  it('imprime le texte de la grille, corrigé', async () => {
    const { tout } = await imprimer(ficheExemple());
    for (const juste of [
      'FICHE D’ENTRETIEN ANNUEL D’ÉVALUATION',
      'ÉVALUATION DES COMPÉTENCES ET DES PERFORMANCES',
      'Compréhension du poste',
      'Connaît parfaitement le poste de travail.',
      'S1/EN05',
      '15/12/2018',
      'BESOINS EN FORMATION',
    ]) {
      expect(tout).toContain(juste);
    }
    for (const faute of [
      'HIERACHIE',
      'Comprehension',
      'ÉVALUATION DES ET',
      'Connait ',
      'ponctuelle',
      // L'évaluation ne fixe plus les objectifs de l'année suivante (ADR-0272).
      'Les objectifs de l’année 2027',
    ]) {
      expect(tout).not.toContain(faute);
    }
  });

  it('l’identification, les dates en lettres et le nom en capitales', async () => {
    const { tout } = await imprimer(ficheExemple());
    expect(tout).toContain('Moussa SARR');
    expect(tout).toContain('Matricule EMP-002');
    // Le jour reste avec son mois : l'espace est insécable.
    expect(tout).toContain('22 décembre 2026');
    expect(tout).toContain('Non');

    const arrive = await imprimer(
      ficheExemple({ agent: { ...ficheExemple().agent, posteDepuis: '2026-03-01' } }),
    );
    expect(arrive.tout).toContain('Oui, depuis le 1er mars 2026');
  });

  it('les compétences managériales, seulement quand l’agent encadre une équipe (ADR-0295)', async () => {
    const manageriales = COMPETENCES.filter((c) => c.manageriale);
    expect(manageriales).toHaveLength(5);
    const sans = await imprimer(ficheExemple());
    for (const c of manageriales) expect(sans.textes).not.toContain(typographie(c.intitule));

    const base = ficheExemple().evaluation;
    const avec = await imprimer(
      ficheExemple({
        encadreUneEquipe: true,
        evaluation: {
          ...base,
          competences: {
            ...base.competences,
            management: 'A',
            accompagnement: 'B',
            delegation: 'C',
            cohesion: 'B',
            exemplarite: 'D',
          },
        },
      }),
    );
    for (const c of COMPETENCES) expect(avec.textes).toContain(typographie(c.intitule));
    // La mention de la fiche vierge ne sert pas sur une fiche remplie.
    expect(avec.textes).not.toContain('Si l’agent encadre une équipe');
    // Au bilan, le A en point fort, le C et le D en points faibles ; le B, nulle part.
    const fois = (phrase: string) => avec.textes.filter((t) => t.includes(phrase)).length;
    expect(fois('Décide rapidement et à bon escient')).toBe(2);
    expect(fois('tendance à tout faire soi-même')).toBe(2);
    expect(fois('contraire à ce qui est exigé de son équipe')).toBe(2);
    expect(fois('donne des retours lorsque c’est nécessaire')).toBe(1);
  });

  it('un champ vide s’imprime « Néant »', async () => {
    const base = ficheExemple();
    const { textes } = await imprimer({ ...base, auto: { ...base.auto, autresRealisations: '' } });
    expect(textes).toContain('Néant');
  });

  it('les préoccupations et souhaits s’impriment sans « Autres commentaires » (ADR-0345)', async () => {
    for (const { textes } of [await imprimer(ficheExemple()), await imprimerLaVierge()]) {
      expect(textes.join(' ').toLowerCase()).toContain('préoccupations et souhaits');
      expect(textes.join(' ')).not.toContain('Autres commentaires');
    }
  });

  it('le noir, avec le bleu et l’orange de l’APIX par touches ; les polices de la DCH', async () => {
    const { pdf } = await imprimer(ficheExemple());
    const couleurs = couleursDe(pdf);
    for (const c of couleurs) expect(COULEURS).toContain(c);
    expect(couleurs).toContain('#004f91');
    expect(couleurs).toContain('#b14600');
    const polices = policesDe(pdf);
    expect(polices).toContain('Raleway-Regular');
    expect(polices).toContain('Raleway-Bold');
    // Exo n'écrivait que le pied de page, retiré (ADR-0337).
    expect(polices).not.toContain('Exo-Regular');
  });

  it('chaque page porte l’en-tête du modèle et son numéro sur le total', async () => {
    const { pdf, textes, suite } = await imprimer(ficheExemple());
    const n = pagesDe(pdf);
    expect(textes.filter((t) => t === 'DCH')).toHaveLength(n);
    expect(textes.filter((t) => t === 'FICHE D’ENTRETIEN ANNUEL D’ÉVALUATION')).toHaveLength(n);
    expect(textes.filter((t) => t === 'Moussa SARR  ·  Matricule EMP-002')).toHaveLength(n);
    for (let i = 1; i <= n; i++) expect(suite).toContain(`Page ${i} sur ${n}`);
  });

  it('la grille des compétences à l’italienne, comme dans le modèle', async () => {
    const { pdf } = await imprimer(ficheExemple());
    expect(italiennesDe(pdf)).toBeGreaterThanOrEqual(1);
    expect(italiennesDe(pdf)).toBeLessThan(pagesDe(pdf));
  });

  it('qui a validé en ligne paraphe : ses initiales, à la main (ADR-0209)', async () => {
    const complete = await imprimer(ficheExemple());
    // L'agent en section 7 ; le N+1 en section 7 et sous ses observations ;
    // le N+2 sous ses commentaires.
    expect(complete.textes.filter((t) => t === 'M.S.')).toHaveLength(1);
    expect(complete.textes.filter((t) => t === 'A.D.')).toHaveLength(2);
    expect(complete.textes.filter((t) => t === 'A.N.')).toHaveLength(1);
    expect(policesDe(complete.pdf)).toContain('Allura-Regular');

    const base = ficheExemple();
    const sansValidation = await imprimer(
      ficheExemple({ validations: { n1: null, agent: null }, n2: { ...base.n2!, le: null } }),
    );
    for (const paraphe of ['M.S.', 'A.D.', 'A.N.']) {
      expect(sansValidation.textes).not.toContain(paraphe);
    }
    expect(policesDe(sansValidation.pdf)).not.toContain('Allura-Regular');
  });

  it('les initiales de chaque prénom et de chaque nom, sans les particules', () => {
    expect(initiales('Mariama CISSÉ')).toBe('M.C.');
    expect(initiales('Moussa Lamine SECK')).toBe('M.L.S.');
    expect(initiales('Jean-Pierre DIOP')).toBe('J.-P.D.');
    expect(initiales('Fatou de SOUZA')).toBe('F.S.');
    expect(initiales('Élodie NDOYE')).toBe('É.N.');
  });

  it('les textes au plus long tiennent, sur autant de pages qu’il faut', async () => {
    const phrase = 'Une phrase assez longue pour remplir la ligne. ';
    const long = (n: number) => phrase.repeat(Math.ceil(n / phrase.length)).slice(0, n);
    const base = ficheExemple();
    const objectifs = Array.from({ length: MAXIMUMS_DE_LA_FICHE.objectifs }, (_, i) => ({
      id: `0b7f1a52-3c3e-4a59-9f2f-1e0f7a3b5d${String(i).padStart(2, '0')}`,
      intitule: long(LONGUEURS_DE_LA_FICHE.intitule),
    }));
    const texte = long(LONGUEURS_DE_LA_FICHE.texte);
    const d = ficheExemple({
      objectifs,
      auto: {
        ...base.auto,
        vecu: texte,
        difficultes: texte,
        autresRealisations: texte,
        avenir: texte,
        missions: texte,
        competencesADevelopper: texte,
        contraintes: texte,
        objectifs: Object.fromEntries(
          objectifs.map((o) => [o.id, { note: 3 as const, resultats: texte }]),
        ),
      },
      evaluation: {
        ...base.evaluation,
        objectifs: Object.fromEntries(
          objectifs.map((o) => [o.id, { note: 2 as const, commentaire: texte }]),
        ),
        formations: Array.from({ length: MAXIMUMS_DE_LA_FICHE.formations }, () => ({
          intitule: long(LONGUEURS_DE_LA_FICHE.ligne),
        })),
      },
      reservee: { comprehension: 'B', tenue: 'B', observations: texte },
      n2: { ...base.n2!, commentaires: texte },
    });
    // Rien ne passe le bas de la page : pdfkit n'a jamais à continuer un
    // texte sur une page de lui-même.
    const deborde = vi.spyOn(PDFDocument.prototype, 'continueOnNewPage');
    try {
      const { pdf, textes, suite } = await imprimer(d);
      const n = pagesDe(pdf);
      expect(n).toBeGreaterThan(15);
      expect(suite).toContain(`Page ${n} sur ${n}`);
      expect(textes).toContain('OBJECTIF 12');
      // Au relevé des notes aussi, chaque intitulé est entier (ADR-0436).
      expect(textes.filter((t) => t.length > 200 && t.endsWith('…'))).toEqual([]);
      expect(deborde).not.toHaveBeenCalled();
    } finally {
      deborde.mockRestore();
    }
  }, 60_000);

  it('douze intitulés de 1 000 capitales se lisent en entier au relevé des notes, qui garde son étiquette (ADR-0436)', async () => {
    const phrase = 'MOBILISER LES MOYENS DE LA DIRECTION POUR ATTEINDRE LES OBJECTIFS DU MANDAT. ';
    const max = LONGUEURS_DE_LA_FICHE.intitule;
    const intitule = `${phrase.repeat(Math.ceil(max / phrase.length)).slice(0, max - 1)}.`;
    expect(intitule).toHaveLength(1000);
    const base = ficheExemple();
    const objectifs = Array.from({ length: MAXIMUMS_DE_LA_FICHE.objectifs }, (_, i) => ({
      id: `0b7f1a52-3c3e-4a59-9f2f-1e0f7a3b5d${String(i).padStart(2, '0')}`,
      intitule,
    }));
    const d = ficheExemple({
      objectifs,
      auto: {
        ...base.auto,
        objectifs: Object.fromEntries(
          objectifs.map((o) => [o.id, { note: 3 as const, resultats: 'Atteint.' }]),
        ),
      },
      evaluation: {
        ...base.evaluation,
        objectifs: Object.fromEntries(
          objectifs.map((o) => [o.id, { note: 2 as const, commentaire: 'Bien.' }]),
        ),
      },
    });
    const ecrits = await pagesDesTextes(() => ficheDEntretienPdf(d));
    // Sous son numéro, puis au relevé : chaque intitulé deux fois, sans « … ».
    expect(ecrits.filter((e) => e.texte === intitule)).toHaveLength(2 * objectifs.length);
    expect(ecrits.filter((e) => e.texte.length > 200 && e.texte.endsWith('…'))).toEqual([]);
    // Deux de ces lignes ne tiennent pas sur une page : l'étiquette du relevé
    // part avec la première, au lieu de rester seule en bas de page.
    const i = ecrits.findIndex((e) => e.texte === 'RELEVÉ DES NOTES OBTENUES');
    expect(i).toBeGreaterThan(0);
    expect(ecrits[i + 1]!.page).toBe(ecrits[i]!.page);
  });

  it('un intitulé posé sous l’ancienne limite, plus long qu’une page, passe à la suivante, entier ; le relevé en donne le début (ADR-0435)', async () => {
    const phrase = 'Réduire les délais de traitement des dossiers, mois après mois. ';
    // L'import a laissé passer un temps ce que porte une cellule d'Excel.
    const max = LONGUEURS_DE_LA_FICHE.intituleEnBase;
    const intitule = phrase
      .repeat(Math.ceil(max / phrase.length))
      .slice(0, max)
      .trim();
    const base = ficheExemple();
    const d = ficheExemple({
      objectifs: [{ ...base.objectifs[0]!, intitule }, ...base.objectifs.slice(1)],
    });
    const deborde = vi.spyOn(PDFDocument.prototype, 'continueOnNewPage');
    try {
      const ecrits = await pagesDesTextes(() => ficheDEntretienPdf(d));
      expect(deborde).not.toHaveBeenCalled();
      // Sous « Objectif 1 », un morceau par page, coupé entre deux mots : rien n'en manque.
      const morceaux = ecrits.filter((e) => e.texte.length > 200 && intitule.includes(e.texte));
      expect(morceaux.length).toBeGreaterThan(5);
      expect(morceaux.map((e) => e.texte).join(' ')).toBe(intitule);
      const pages = morceaux.map((e) => e.page);
      expect(pages).toEqual(pages.map((_, i) => pages[0]! + i));
      // Le relevé des notes : son début, plus que la limite d'aujourd'hui,
      // puis « … », sur moins d'une demi-page.
      const releve = ecrits.filter(
        (e) => e.texte.endsWith('…') && intitule.startsWith(e.texte.slice(0, -1)),
      );
      expect(releve).toHaveLength(1);
      expect(releve[0]!.texte.length).toBeGreaterThan(LONGUEURS_DE_LA_FICHE.intitule);
      expect(releve[0]!.texte.length).toBeLessThan(3000);
      expect(releve[0]!.page).toBeGreaterThan(pages.at(-1)!);
    } finally {
      deborde.mockRestore();
    }
  });

  it('un intitulé sans une espace, long comme une cellule d’Excel, s’écrit vite et en entier (ADR-0435)', async () => {
    const intitule = 'x'.repeat(LONGUEURS_DE_LA_FICHE.intituleEnBase);
    const base = ficheExemple();
    const d = ficheExemple({ objectifs: [{ ...base.objectifs[0]!, intitule }] });
    const deborde = vi.spyOn(PDFDocument.prototype, 'continueOnNewPage');
    try {
      const debut = Date.now();
      const { textes } = await imprimer(d);
      // pdfkit coupait lui-même ce mot en remesurant tout le reste à chaque
      // ligne : des minutes. Coupé d'avance, il prend moins d'une seconde.
      expect(Date.now() - debut).toBeLessThan(15_000);
      expect(deborde).not.toHaveBeenCalled();
      const ecrit = textes
        .filter((t) => /^[x\n]+$/.test(t))
        .join('')
        .replace(/\n/g, '');
      expect(ecrit).toBe(intitule);
    } finally {
      deborde.mockRestore();
    }
  });
});

describe('la fiche vierge', () => {
  it('porte toutes les sections, celles de l’agent, du N+1 et du N+2', async () => {
    const { tout } = await imprimerLaVierge();
    for (const titre of [
      'IDENTIFICATION DE L’AGENT ET DE L’ÉVALUATEUR',
      'BILAN DE L’ANNÉE 2026',
      'ÉVALUATION DES COMPÉTENCES ET DES PERFORMANCES',
      'SYNTHÈSE DE L’ÉVALUATION',
      'BESOINS EN FORMATION',
      'PRÉOCCUPATIONS ET SOUHAITS DE L’AGENT',
      'VALIDATION ET SUIVI',
      'PARTIE STRICTEMENT RÉSERVÉE À LA HIÉRARCHIE',
      'Bilan général du N+1',
      'Commentaires du N+2',
    ]) {
      expect(tout).toContain(titre);
    }
    // La partie 8.2 s'appelle « Bilan général du N+1 » (ADR-0320).
    expect(tout).not.toContain('Observations du N+1');
    // Rien sur l'année suivante : ses objectifs ont leur propre campagne (ADR-0272).
    expect(tout).not.toContain('2027');
  });

  it('rien n’y est rempli : ni nom, ni niveau, ni « Néant »', async () => {
    const { textes, tout } = await imprimerLaVierge();
    for (const rempli of ['Néant', 'Non renseigné', 'Sans objet', 'À fixer']) {
      expect(textes).not.toContain(rempli);
    }
    expect(tout).not.toContain('Validation en ligne');
    // Le bandeau de chaque page ne nomme personne.
    expect(tout).not.toContain('Matricule ');
  });

  it('trois objectifs à remplir ; les quinze compétences, sans mention (ADR-0295, ADR-0297)', async () => {
    const { textes } = await imprimerLaVierge();
    expect(textes).toContain('OBJECTIF 3');
    expect(textes).not.toContain('OBJECTIF 4');
    for (const c of COMPETENCES) expect(textes).toContain(typographie(c.intitule));
    expect(textes).not.toContain('Si l’agent encadre une équipe');
    expect(textes).not.toContain('Personnel cadre seulement');
  });

  it('chaque page porte l’en-tête du modèle ; la grille des compétences à l’italienne', async () => {
    const { pdf, textes, suite } = await imprimerLaVierge();
    const n = pagesDe(pdf);
    expect(textes.filter((t) => t === 'DCH')).toHaveLength(n);
    expect(textes.filter((t) => t === 'FICHE D’ENTRETIEN ANNUEL D’ÉVALUATION')).toHaveLength(n);
    for (let i = 1; i <= n; i++) expect(suite).toContain(`Page ${i} sur ${n}`);
    expect(italiennesDe(pdf)).toBeGreaterThanOrEqual(1);
  });

  it('les couleurs et les polices de la fiche remplie, sans paraphe', async () => {
    const { pdf } = await imprimerLaVierge();
    for (const c of couleursDe(pdf)) expect(COULEURS).toContain(c);
    expect(policesDe(pdf)).toContain('Raleway-Bold');
    expect(policesDe(pdf)).not.toContain('Allura-Regular');
  });
});

describe('les compétences dans l’auto-évaluation (ADR-0297)', () => {
  it('chaque niveau se dit aussi à la première personne', () => {
    for (const c of COMPETENCES) {
      for (const n of ['A', 'B', 'C', 'D'] as const) {
        const phrase = c.niveauxDeLAgent[n];
        expect(phrase).toMatch(/\b(je|mon|ma|mes)\b|j’/i);
        // Plus de « son », « sa » ou « ses » : c'est l'agent qui parle.
        expect(phrase).not.toMatch(/(^|\s)(son|sa|ses)\s/i);
        expect(phrase.endsWith('.')).toBe(true);
      }
    }
  });

  it('la fiche complète porte la note de l’agent, de 4 à 1, devant les niveaux du N+1 (ADR-0338)', async () => {
    const base = ficheExemple();
    const avec = await imprimer(base);
    const sans = await imprimer(ficheExemple({ auto: { ...base.auto, competences: {} } }));
    const fois = (textes: string[], t: string) => textes.filter((x) => x === t).length;
    // Six compétences notées A par l'agent, soit 4 : devant les niveaux du N+1,
    // puis dans la colonne de l'agent du relevé. Plus de lettre : sans
    // auto-évaluation, un tiret sur chaque ligne.
    expect(fois(avec.textes, '4') - fois(sans.textes, '4')).toBe(6 + 6);
    expect(fois(avec.textes, 'A')).toBe(fois(sans.textes, 'A'));
    expect(fois(sans.textes, '–') - fois(avec.textes, '–')).toBe(10);
  });

  it('les colonnes de la grille vont de 4 · Excellent à 1 · Non acceptable (ADR-0338)', async () => {
    const colonnes = [
      '4  ·  EXCELLENT',
      '3  ·  SATISFAISANT',
      '2  ·  À AMÉLIORER',
      '1  ·  NON ACCEPTABLE',
    ];
    for (const { textes } of [
      await imprimer(ficheExemple()),
      await capter(() => ficheDeLAgentPdf(ficheExemple())),
      await imprimerLaVierge(),
    ]) {
      expect(textes).toEqual(expect.arrayContaining(colonnes));
      expect(textes.some((x) => /^[A-D] {2}· {2}/.test(x))).toBe(false);
    }
  });

  it('obligatoires pour partir au N+1 : dix compétences, ou quinze avec une équipe', () => {
    const auto = { ...ficheExemple().auto, competences: {} };
    const objectifs = ficheExemple().objectifs;
    const competencesQuiManquent = (encadreUneEquipe: boolean) =>
      ceQuiManqueALAutoEvaluation(auto, objectifs, encadreUneEquipe).filter((m) =>
        m.startsWith('la compétence'),
      );
    expect(competencesQuiManquent(false)).toHaveLength(10);
    expect(competencesQuiManquent(true)).toHaveLength(15);
    expect(ceQuiManqueALAutoEvaluation(ficheExemple().auto, objectifs, false)).toEqual([]);
    expect(reponsesObligatoiresDeLAuto(objectifs, false)).toBe(6 + 2 * 3 + 10);
    expect(reponsesObligatoiresDeLAuto(objectifs, true)).toBe(6 + 2 * 3 + 15);
  });
});

describe('une phrase au moins (ADR-0320)', () => {
  // 29 caractères, puis 30 avec le point final.
  const COURTE = 'Une année riche en nouveautés';
  const PHRASE = `${COURTE}.`;

  it('30 caractères, sans les blancs du bord ni ceux en trop, accents comptés une fois', () => {
    expect(UNE_PHRASE).toBe(30);
    expect([faitUnePhrase(COURTE), faitUnePhrase(PHRASE)]).toEqual([false, true]);
    expect(longueurDUneReponse(`  ${COURTE.replace(/ /g, '   ')}  `)).toBe(29);
    expect(faitUnePhrase(`Une année\n\nriche en nouveautés.`)).toBe(true);
    // Un accent tapé en deux signes compte pour une lettre.
    expect(longueurDUneReponse(COURTE.normalize('NFD'))).toBe(29);
    for (const vide of ['', 'RAS', '-', ' '.repeat(40)]) expect(faitUnePhrase(vide)).toBe(false);
  });

  it('l’agent : le vécu de l’année et l’avenir professionnel', () => {
    const { auto, objectifs } = ficheExemple();
    const manque = (vecu: string, avenir: string) =>
      ceQuiManqueALAutoEvaluation({ ...auto, vecu, avenir }, objectifs, false);
    expect(manque('RAS', '-')).toEqual(['le vécu de l’année', 'l’avenir professionnel']);
    expect(manque(COURTE, PHRASE)).toEqual(['le vécu de l’année']);
    expect(manque(PHRASE, PHRASE)).toEqual([]);
  });

  it('le N+1 : le commentaire de chaque objectif, juste après sa note (ADR-0339)', () => {
    const d = ficheExemple();
    const [o1] = d.objectifs;
    const manque = (commentaires: readonly string[]) =>
      ceQuiManqueALEvaluationDuN1(
        {
          ...d.evaluation,
          objectifs: Object.fromEntries(
            d.objectifs.map((o, i) => [o.id, { note: 3 as const, commentaire: commentaires[i]! }]),
          ),
        },
        d.objectifs,
        d.encadreUneEquipe,
      );
    expect(manque([PHRASE, PHRASE, PHRASE])).toEqual([]);
    expect(manque(['', 'RAS', COURTE])).toEqual([
      'le commentaire de l’objectif 1',
      'le commentaire de l’objectif 2',
      'le commentaire de l’objectif 3',
    ]);
    // Sans note ni commentaire : la note d'abord, puis le commentaire.
    const vide = ceQuiManqueALEvaluationDuN1(
      { ...d.evaluation, objectifs: { [o1!.id]: { note: 4, commentaire: PHRASE } } },
      d.objectifs,
      d.encadreUneEquipe,
    );
    expect(vide.slice(0, 4)).toEqual([
      'la note de l’objectif 2',
      'le commentaire de l’objectif 2',
      'la note de l’objectif 3',
      'le commentaire de l’objectif 3',
    ]);
  });

  it('l’agent ne commente plus ses objectifs : ses résultats obtenus suffisent (ADR-0339)', () => {
    const { auto, objectifs } = ficheExemple();
    expect(ceQuiManqueALAutoEvaluation(auto, objectifs, false)).toEqual([]);
    const lue = autoEvaluationSchema.parse({
      ...auto,
      objectifs: {
        [objectifs[0]!.id]: { note: 4, resultats: 'Fait.', commentaire: 'Écrit avant.' },
      },
    });
    expect(lue.objectifs[objectifs[0]!.id]).toEqual({ note: 4, resultats: 'Fait.' });
  });

  it('la partie réservée, à part : la synthèse générale, puis le bilan général (ADR-0356)', () => {
    const d = ficheExemple();
    const manque = (observations: string) =>
      ceQuiManqueALaPartieReservee({ ...d.reservee!, observations });
    expect(manque('')).toEqual(['le bilan général']);
    expect(manque('RAS')).toEqual(['le bilan général']);
    expect(manque(PHRASE)).toEqual([]);
    expect(
      ceQuiManqueALaPartieReservee({ comprehension: null, tenue: null, observations: '' }),
    ).toEqual(['la compréhension du poste', 'la tenue du poste', 'le bilan général']);
    // L'évaluation se vérifie sans elle : ce qui manque à l'une ne se lit pas dans l'autre.
    expect(ceQuiManqueALEvaluationDuN1(d.evaluation, d.objectifs, d.encadreUneEquipe)).toEqual([]);
  });

  it('la transmission pour signature attend les deux, la partie réservée après l’entretien (ADR-0422)', () => {
    const d = ficheExemple();
    const manque = (ecriture: Partial<{ evaluation: EvaluationDuN1; reservee: PartieReservee }>) =>
      ceQuiManqueALaTransmission(
        { evaluation: d.evaluation, reservee: d.reservee!, ...ecriture },
        d.objectifs,
        d.encadreUneEquipe,
      );
    expect(manque({})).toEqual([]);
    expect(manque({ reservee: { ...d.reservee!, tenue: null, observations: 'RAS' } })).toEqual([
      'la tenue du poste',
      'le bilan général',
    ]);
    // Dans l'ordre de la fiche : les notes, la partie réservée, puis l'entretien (ADR-0424).
    expect(
      manque({
        evaluation: { ...d.evaluation, entretienConfirme: false, dateDeLEntretien: null },
        reservee: { comprehension: null, tenue: null, observations: '' },
      }),
    ).toEqual([
      'la compréhension du poste',
      'la tenue du poste',
      'le bilan général',
      'la confirmation de l’entretien',
    ]);
    // Seule, l'évaluation garde son ordre : les notes, puis l'entretien.
    expect(
      ceQuiManqueALEvaluationDuN1(
        { ...d.evaluation, competences: {}, entretienConfirme: false },
        d.objectifs,
        false,
      ).at(-1),
    ).toBe('la confirmation de l’entretien');
  });
});

describe('les compétences managériales (ADR-0295)', () => {
  it('cinq, après les dix de tout le personnel ; « Management » garde sa clé', () => {
    const manageriales = ['management', 'accompagnement', 'delegation', 'cohesion', 'exemplarite'];
    expect(COMPETENCES).toHaveLength(15);
    expect(COMPETENCES.slice(10).map((c) => c.cle)).toEqual(manageriales);
    expect(COMPETENCES.filter((c) => c.manageriale).map((c) => c.cle)).toEqual(manageriales);
    // La note de l'ancien critère « Management » se relit.
    const avant = { ...evaluationDuN1Vide(), competences: { management: 'B' } };
    expect(evaluationDuN1Schema.parse(avant).competences).toEqual({ management: 'B' });
  });

  it('obligatoires quand l’agent encadre une équipe, absentes sinon', () => {
    const d = ficheExemple();
    const competencesQuiManquent = (encadreUneEquipe: boolean) =>
      ceQuiManqueALEvaluationDuN1(d.evaluation, d.objectifs, encadreUneEquipe).filter((m) =>
        m.startsWith('la compétence'),
      );
    expect(competencesQuiManquent(false)).toEqual([]);
    expect(competencesQuiManquent(true)).toEqual(
      COMPETENCES.filter((c) => c.manageriale).map((c) => `la compétence « ${c.intitule} »`),
    );
  });
});

describe('le bilan global (ADR-0292)', () => {
  it('A en point fort, C ou D en point faible, B en rien, dans l’ordre de la grille', () => {
    const competences = {
      qualite: 'A',
      organisation: 'C',
      equipe: 'B',
      assiduite: 'D',
      management: 'A',
      delegation: 'C',
    } as const;
    expect(pointsDuBilan(competences, false)).toEqual({
      forts: ['Travail irréprochable et constant.'],
      faibles: [
        'Difficultés à respecter les délais.',
        'Beaucoup d’absences et de retards, ne se consacre jamais à son travail.',
      ],
    });
    // Les compétences managériales comptent quand l'agent encadre une équipe (ADR-0295).
    expect(pointsDuBilan(competences, true)).toEqual({
      forts: [
        'Travail irréprochable et constant.',
        'Très fort ascendant, aptitude naturelle à diriger. Décide rapidement et à bon escient, assume ses décisions.',
      ],
      faibles: [
        'Difficultés à respecter les délais.',
        'Beaucoup d’absences et de retards, ne se consacre jamais à son travail.',
        'Délègue peu ou mal, tendance à tout faire soi-même.',
      ],
    });
    expect(pointsDuBilan({}, true)).toEqual({ forts: [], faibles: [] });
  });

  it('les points forts, les axes et le plan d’action écrits avant ne se relisent plus', () => {
    const avant = {
      ...evaluationDuN1Vide(),
      pointsForts: 'Rigueur.',
      axesDeDeveloppement: 'Déléguer.',
      plan: [{ action: 'Tutorat par un pair', delai: '3 mois', suivi: '' }],
    };
    const lue = evaluationDuN1Schema.parse(avant);
    for (const cle of ['pointsForts', 'axesDeDeveloppement', 'plan']) {
      expect(lue).not.toHaveProperty(cle);
    }
  });

  it('ne demande plus de points forts ni d’axes pour partir', () => {
    const d = ficheExemple();
    const manque = ceQuiManqueALEvaluationDuN1(
      d.evaluation,
      d.objectifs,
      d.encadreUneEquipe,
    ).join();
    expect(manque).not.toContain('points forts');
    expect(manque).not.toContain('axes');
  });
});

describe('la typographie', () => {
  it('l’apostrophe courbe et les espaces insécables de la ponctuation française', () => {
    expect(typographie("L'avis : oui ? « Bien » ; non !")).toBe('L’avis : oui ? « Bien » ; non !');
  });

  it('un nombre reste avec ce qui le suit : « 1 % », « 48 heures »', () => {
    expect(typographie('Moins de 1 % en 48 heures, sur 312 dossiers en 2026.')).toBe(
      'Moins de 1\u00a0% en 48\u00a0heures, sur 312\u00a0dossiers en 2026.',
    );
  });
});

describe('les notes des objectifs, de 1 à 4 (ADR-0275, ADR-0276, ADR-0338)', () => {
  const id = '0193a4c2-6f1e-7c3a-9b2d-4e5f6a7b8c9d';
  /** La fiche d'exemple, notée par le N+1 ; arrondie à 2 s'il y a lieu. */
  const noteeParLeN1 = (notes: readonly (1 | 2 | 3 | 4)[], arrondi = false, pourquoi = '') => {
    const d = ficheExemple();
    return {
      ...d,
      evaluation: {
        ...d.evaluation,
        objectifs: Object.fromEntries(
          d.objectifs.map((o, i) => [o.id, { note: notes[i]!, commentaire: '' }]),
        ),
        arrondi,
        justificationDeLArrondi: pourquoi,
      },
    };
  };

  it('les lettres d’avant se relisent en notes : A 4, B 3, C 2, D 1', () => {
    const auto = autoEvaluationSchema.parse({
      ...autoEvaluationVide(),
      objectifs: { [id]: { niveau: 'A', resultats: '', commentaire: 'Écrit avant.' } },
    });
    // Le commentaire de l'agent écrit avant ne se relit plus (ADR-0339).
    expect(auto.objectifs[id]).toEqual({ note: 4, resultats: '' });
    for (const [lettre, note] of [
      ['B', 3],
      ['C', 2],
      ['D', 1],
    ] as const) {
      const lue = evaluationDuN1Schema
        .partial()
        .parse({ objectifs: { [id]: { niveau: lettre, commentaire: '' } } });
      expect(lue.objectifs?.[id]?.note).toBe(note);
    }
    // Une note se garde telle quelle ; hors de l'échelle, elle est refusée.
    expect(appreciationDuN1Schema.parse({ note: 1, commentaire: '' }).note).toBe(1);
    for (const hors of [0, 5]) {
      expect(appreciationDuN1Schema.safeParse({ note: hors, commentaire: '' }).success).toBe(false);
    }
  });

  it('les libellés : Dépassé, Atteint, Partiellement réalisé, Non réalisé (ADR-0339)', () => {
    expect(NOTES_D_ATTEINTE).toEqual({
      4: 'Dépassé',
      3: 'Atteint',
      2: 'Partiellement réalisé',
      1: 'Non réalisé',
    });
  });

  it('la moyenne, sur 4, une fois chaque objectif noté', () => {
    expect(NOTE_SUR).toBe(4);
    expect(moyenneDesNotes([4, 3, 3])).toBeCloseTo(10 / 3);
    expect(moyenneDesNotes([1, 1])).toBe(1);
    expect(moyenneDesNotes([4, null])).toBeNull();
    expect(moyenneDesNotes([])).toBeNull();
  });

  it('la moyenne s’écrit au centième, sans zéro inutile (ADR-0277)', () => {
    expect([3, 2, 2.5, 1.5, 2.25, 10 / 3, 5 / 3].map(moyenneEnChiffres)).toEqual([
      '3',
      '2',
      '2,5',
      '1,5',
      '2,25',
      '3,33',
      '1,67',
    ]);
  });

  it('le relevé : la note de chaque objectif, à l’auto-évaluation et chez le N+1', () => {
    const d = ficheExemple();
    const { lignes, moyennes, arrondi } = releveDesObjectifs(d.objectifs, d.auto, d.evaluation);
    expect(lignes.map((l) => [l.agent, l.n1])).toEqual([
      [4, 4],
      [3, 3],
      [2, 2],
    ]);
    // 4, 3 et 2 : 3 de moyenne, de chaque côté.
    expect([moyennes, arrondi]).toEqual([{ agent: 3, n1: 3 }, false]);
    // Sans le N+1, la partie de l'agent seule.
    expect(releveDesObjectifs(d.objectifs, d.auto, null).moyennes).toEqual({ agent: 3, n1: null });
  });

  it('l’arrondi à 2 : de 1,5 à moins de 2, et justifié', () => {
    expect([1.5, 1.99, 2, 1.49, null].map(arrondiPossible)).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
    const manque = (d: ReturnType<typeof noteeParLeN1>) =>
      ceQuiManqueALEvaluationDuN1(d.evaluation, d.objectifs, d.encadreUneEquipe).join();
    // 2, 2 et 1 : 1,67. Arrondie, la moyenne demande pourquoi.
    expect(manque(noteeParLeN1([2, 2, 1], true))).toContain('la justification de l’arrondi');
    expect(manque(noteeParLeN1([2, 2, 1], true, 'Six mois d’arrêt.'))).not.toContain('arrondi');
    expect(manque(noteeParLeN1([2, 2, 1]))).not.toContain('arrondi');
    // 3, 3 et 3 : rien à arrondir ; la demande reste sans effet, et tombe au départ.
    const sans = noteeParLeN1([3, 3, 3], true);
    expect(manque(sans)).not.toContain('arrondi');
    expect(avecSonArrondi(sans.evaluation, sans.objectifs)).toMatchObject({
      arrondi: false,
      justificationDeLArrondi: '',
    });
    const arrondie = noteeParLeN1([2, 2, 1], true, 'Six mois d’arrêt.');
    expect(releveDesObjectifs(arrondie.objectifs, arrondie.auto, arrondie.evaluation).arrondi).toBe(
      true,
    );
  });

  it('le PDF imprime la note de chaque objectif, de Dépassé à Partiellement réalisé, et le relevé', async () => {
    const { textes } = await imprimer(ficheExemple());
    expect(textes).toContain('RELEVÉ DES NOTES OBTENUES');
    expect(textes).toContain('AUTO-ÉVALUATION');
    expect(textes).toContain('Moyenne');
    // La moyenne de l'agent, celle du N+1, et la part des objectifs dans la note obtenue.
    expect(textes.filter((t) => t === '3 / 4')).toHaveLength(3);
    // Les notes de l'agent et du N+1 : 4 Dépassé, 3 Atteint, 2 Partiellement réalisé.
    expect(textes).toEqual(
      expect.arrayContaining(['4', 'Dépassé', '3', 'Atteint', '2', 'Partiellement réalisé']),
    );
    for (const avant of ['Bien', 'Passable', 'Insuffisant', 'Réalisé']) {
      expect(textes).not.toContain(avant);
    }
    expect(textes).not.toContain('Moyenne retenue');
    // Arrondie à 2 : la moyenne retenue, et pourquoi.
    const arrondie = await imprimer(noteeParLeN1([2, 2, 1], true, 'Six mois d’arrêt maladie.'));
    expect(arrondie.textes).toContain('1,67 / 4');
    expect(arrondie.textes).toContain('Moyenne retenue');
    expect(arrondie.textes).toContain('2 / 4');
    expect(arrondie.tout).toContain('Six mois d’arrêt maladie.');
    // La partie de l'agent seule : sa note seule.
    const agent = await capter(() => ficheDeLAgentPdf(ficheExemple()));
    expect(agent.textes).toContain('RELEVÉ DES NOTES OBTENUES');
    expect(agent.textes).not.toContain('AUTO-ÉVALUATION');
    expect(agent.textes.filter((t) => t === '3 / 4')).toHaveLength(1);
    // La fiche vierge : les notes à cocher, les moyennes à écrire, l'arrondi à cocher.
    const vierge = await imprimerLaVierge();
    expect(vierge.textes).toContain('RELEVÉ DES NOTES OBTENUES');
    expect(vierge.textes).toContain('/ 4');
    expect(vierge.textes).toContain('Arrondi à 2');
    // Le chiffre de chaque note et ce qu'elle veut dire, à cocher.
    expect(vierge.textes).toEqual(expect.arrayContaining(['4  ', '3  ', '2  ', '1  ']));
    expect(vierge.textes).toEqual(
      expect.arrayContaining(['Dépassé', 'Atteint', 'Partiellement réalisé', 'Non réalisé']),
    );
    // Sans objectif, pas de relevé des objectifs (ADR-0275) : reste celui des
    // compétences (ADR-0322).
    const releves = (t: string[]) => t.filter((x) => x === 'RELEVÉ DES NOTES OBTENUES').length;
    expect(releves(textes)).toBe(2);
    const sans = await imprimer(ficheExemple({ objectifs: [] }));
    expect(releves(sans.textes)).toBe(1);
  });
});

describe('la note des compétences, sur 4, sans poids (ADR-0338)', () => {
  const dix = competencesDe(false);
  const quinze = competencesDe(true);
  const manageriales = COMPETENCES.filter((c) => c.manageriale);
  const partout = (niveau: Niveau, liste: readonly Competence[] = dix) =>
    Object.fromEntries(liste.map((c) => [c.cle, niveau])) as Partial<
      Record<CleDeCompetence, Niveau>
    >;

  it('A vaut 4, B 3, C 2, D 1 ; chaque compétence compte autant que les autres', () => {
    expect(POINTS_DU_NIVEAU).toEqual({ A: 4, B: 3, C: 2, D: 1 });
    for (const c of COMPETENCES) expect(c).not.toHaveProperty('coefficient');
    expect(noteDesCompetences(dix, partout('A'))).toBe(4);
    expect(noteDesCompetences(dix, partout('B'))).toBe(3);
    expect(noteDesCompetences(dix, partout('D'))).toBe(1);
    // A en qualité du travail, D en assiduité, B ailleurs : (4 + 1 + 8 × 3) / 10.
    expect(noteDesCompetences(dix, { ...partout('B'), qualite: 'A', assiduite: 'D' })).toBe(2.9);
    // Six A et quatre B chez l'agent ; quatre A, cinq B et un C chez le N+1.
    const { auto, evaluation } = ficheExemple();
    expect(noteDesCompetences(dix, auto.competences)).toBe(3.6);
    expect(noteDesCompetences(dix, evaluation.competences)).toBe(3.3);
    // Tant qu'une compétence manque, pas de note.
    expect(noteDesCompetences(dix, { ...auto.competences, qualite: null })).toBeNull();
    expect(noteDesCompetences(dix, {})).toBeNull();
    expect(noteDesCompetences([], partout('A'))).toBeNull();
  });

  it('une personne qui encadre : une seule note, la moyenne des quinze compétences', () => {
    expect(LIBELLE_DE_LA_NOTE_DES_COMPETENCES).toBe('Note des compétences tech. et soft skills');
    const sans = releveDesCompetences(partout('B'), partout('A'), false);
    expect(sans.lignes.map((l) => l.rang)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(sans.notes).toEqual({ agent: 3, n1: 4 });
    const avec = releveDesCompetences(
      partout('B', quinze),
      { ...partout('A', quinze), delegation: 'C' },
      true,
    );
    expect(avec.lignes.map((l) => l.rang)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
    expect(avec.lignes.slice(10).map((l) => l.competence)).toEqual(manageriales);
    // La délégation à 2, les quatorze autres à 4 : (14 × 4 + 2) / 15.
    expect(avec.notes.agent).toBe(3);
    expect(avec.notes.n1).toBeCloseTo(58 / 15);
    // Sans N+1 : les points et la note de l'agent seuls.
    const sansN1 = releveDesCompetences(partout('C'), null, false);
    expect(sansN1.notes).toEqual({ agent: 2, n1: null });
    expect(sansN1.lignes.every((l) => l.agent === 2 && l.n1 === null)).toBe(true);
  });

  it('le relevé des quinze compétences tient sur une page, à la française au besoin', async () => {
    const base = ficheExemple();
    const manager = ficheExemple({
      encadreUneEquipe: true,
      auto: {
        ...base.auto,
        competences: { ...base.auto.competences, ...partout('A', manageriales) },
      },
      evaluation: {
        ...base.evaluation,
        competences: { ...base.evaluation.competences, ...partout('B', manageriales) },
      },
    });
    for (const fabriquer of [() => ficheDEntretienPdf(manager), () => ficheViergePdf(2026)]) {
      const textes = await pagesDesTextes(fabriquer);
      // Le dernier relevé est celui des compétences : son titre, sa première
      // compétence, la dernière et la note sont sur la même page.
      const titre = textes.filter((x) => x.texte === 'RELEVÉ DES NOTES OBTENUES').at(-1)!;
      const apres = textes.slice(textes.indexOf(titre));
      const premiere = apres.find((x) => x.texte === 'Connaissances techniques et pratiques')!;
      const derniere = apres.find((x) => x.texte === typographie(manageriales.at(-1)!.intitule))!;
      const note = apres.find((x) => x.texte === LIBELLE_DE_LA_NOTE_DES_COMPETENCES)!;
      expect([premiere.page, derniere.page, note.page]).toEqual([
        titre.page,
        titre.page,
        titre.page,
      ]);
    }
  });

  it('le PDF porte le relevé : les points et la note des compétences, sur 4, sans poids', async () => {
    const complete = await imprimer(ficheExemple());
    // Plus de poids par compétence : seul le tableau de la note obtenue en a.
    expect(complete.textes.filter((t) => t === 'POIDS')).toHaveLength(1);
    for (const p of ['20', '30', '50']) expect(complete.textes).not.toContain(`${p} %`);
    expect(complete.textes).toContain('Note des compétences tech. et soft skills');
    expect(complete.textes).toContain('3,6 / 4');
    expect(complete.textes).toContain('3,3 / 4');
    expect(complete.textes).not.toContain('Note des capacités managériales');
    // La partie de l'agent : sa note seule.
    const agent = await capter(() => ficheDeLAgentPdf(ficheExemple()));
    expect(agent.textes).toContain('3,6 / 4');
    expect(agent.textes).not.toContain('3,3 / 4');
    // Une personne qui encadre : une seule note, sur les quinze compétences.
    const base = ficheExemple();
    const manager = await imprimer(
      ficheExemple({
        encadreUneEquipe: true,
        auto: {
          ...base.auto,
          competences: { ...base.auto.competences, ...partout('A', manageriales) },
        },
        evaluation: {
          ...base.evaluation,
          competences: { ...base.evaluation.competences, ...partout('B', manageriales) },
        },
      }),
    );
    expect(manager.textes).not.toContain('Note des capacités managériales');
    expect(
      manager.textes.filter((t) => t === 'Note des compétences tech. et soft skills'),
    ).toHaveLength(1);
    // L'agent : (11 × 4 + 4 × 3) / 15 ; le N+1 : (4 × 4 + 10 × 3 + 2) / 15.
    expect(manager.textes).toEqual(expect.arrayContaining(['3,73 / 4', '3,2 / 4']));
    // La fiche vierge : les deux notes des compétences et les deux moyennes
    // des objectifs à écrire, puis les quatre de la note obtenue (ADR-0340).
    const vierge = await imprimerLaVierge();
    expect(vierge.textes).toContain('Note des compétences tech. et soft skills');
    expect(vierge.textes).not.toContain('Note des capacités managériales');
    expect(vierge.textes.filter((t) => t === '/ 4')).toHaveLength(2 + 2 + 4);
  });
});

describe('la note obtenue, dans la synthèse (ADR-0323, ADR-0340)', () => {
  const manageriales = (niveau: Niveau) =>
    Object.fromEntries(COMPETENCES.filter((c) => c.manageriale).map((c) => [c.cle, niveau]));

  it('la fiche vierge porte les poids, et ceux des autres cas sous le tableau (ADR-0337)', async () => {
    const vierge = await imprimerLaVierge();
    expect(vierge.textes).toEqual(
      expect.arrayContaining(['60 % ou 40 %', '40 %', '20 %', 'Capacités managériales']),
    );
    expect(vierge.tout).toContain(
      '40 % pour les objectifs et 20 % pour les capacités managériales quand l’agent ' +
        'encadre une équipe. Sans objectifs : 100 % pour les compétences, ou 70 % ' +
        'et 30 % avec une équipe.',
    );
  });

  it('le poids de chaque part : 60 et 40, ou 40, 40 et 20 avec une équipe ; sans objectifs, 100, ou 70 et 30', () => {
    expect(poidsDeLaNote(true, false)).toEqual({ objectifs: 60, competences: 40 });
    expect(poidsDeLaNote(true, true)).toEqual({ objectifs: 40, competences: 40, manageriales: 20 });
    expect(poidsDeLaNote(false, false)).toEqual({ competences: 100 });
    expect(poidsDeLaNote(false, true)).toEqual({ competences: 70, manageriales: 30 });
    for (const [o, e] of [
      [true, false],
      [true, true],
      [false, false],
      [false, true],
    ] as const) {
      expect(Object.values(poidsDeLaNote(o, e)).reduce((s, p) => s + p, 0)).toBe(100);
    }
  });

  it('chaque part selon son poids ; la moyenne retenue quand elle est arrondie à 2', () => {
    const d = ficheExemple();
    // 3 pour les objectifs, 3,3 pour les compétences : 0,6 × 3 + 0,4 × 3,3.
    const sans = noteObtenue(d.objectifs, d.evaluation, false);
    expect(sans.parts.map((p) => [p.part, p.note, p.poids])).toEqual([
      ['objectifs', 3, 60],
      ['competences', 3.3, 40],
    ]);
    expect(sans.note).toBeCloseTo(3.12);
    expect(moyenneEnChiffres(sans.note!)).toBe('3,12');
    // Une personne qui encadre : les capacités managériales à part, pour 20 %,
    // sur leurs cinq compétences ; les dix autres gardent leur note, 3,3.
    const equipe = {
      ...d.evaluation,
      competences: { ...d.evaluation.competences, ...manageriales('A') },
    };
    const avecEquipe = noteObtenue(d.objectifs, equipe, true);
    expect(avecEquipe.parts.map((p) => [p.part, p.note, p.poids])).toEqual([
      ['objectifs', 3, 40],
      ['competences', 3.3, 40],
      ['manageriales', 4, 20],
    ]);
    expect(avecEquipe.note).toBeCloseTo(0.4 * 3 + 0.4 * 3.3 + 0.2 * 4);
    // Le relevé sous la grille, lui, garde une seule note pour les quinze (ADR-0338).
    expect(releveDesCompetences(equipe.competences, null, true).notes.agent).toBeCloseTo(
      (33 + 5 * 4) / 15,
    );
    // 2, 2 et 1 : 1,67, arrondie à 2 ; c'est 2 qui compte.
    const arrondie = {
      ...d.evaluation,
      objectifs: Object.fromEntries(
        d.objectifs.map((o, i) => [o.id, { note: ([2, 2, 1] as const)[i]!, commentaire: '' }]),
      ),
      arrondi: true,
      justificationDeLArrondi: 'Six mois d’arrêt.',
    };
    expect(noteObtenue(d.objectifs, arrondie, false).parts[0]!.note).toBe(2);
  });

  it('sans objectif, les compétences seules, ou 70 et 30 avec une équipe ; rien tant qu’une note manque', () => {
    const d = ficheExemple();
    const sans = noteObtenue([], d.evaluation, false);
    expect(sans.parts).toEqual([{ part: 'competences', note: 3.3, poids: 100 }]);
    expect(sans.note).toBeCloseTo(3.3);
    const equipe = {
      ...d.evaluation,
      competences: { ...d.evaluation.competences, ...manageriales('C') },
    };
    expect(noteObtenue([], equipe, true).note).toBeCloseTo(0.7 * 3.3 + 0.3 * 2);
    // Une compétence managériale sans niveau : la note attend.
    expect(noteObtenue(d.objectifs, d.evaluation, true).note).toBeNull();
    expect(noteObtenue(d.objectifs, { ...d.evaluation, objectifs: {} }, false).note).toBeNull();
  });

  it('la même note sur l’auto-évaluation : les mêmes parts, les mêmes poids, sans arrondi (ADR-0332)', () => {
    const d = ficheExemple();
    // 4, 3 et 2 pour les objectifs : 3 ; 3,6 pour les compétences.
    const deLAgent = noteDeLAgent(d.objectifs, d.auto, false);
    expect(deLAgent.parts).toEqual([
      { part: 'objectifs', note: 3, poids: 60 },
      { part: 'competences', note: 3.6, poids: 40 },
    ]);
    expect(deLAgent.note).toBeCloseTo(0.6 * 3 + 0.4 * 3.6);
    // L'agent se note plus haut que le N+1 sur trois compétences.
    expect(deLAgent.note).toBeGreaterThan(noteObtenue(d.objectifs, d.evaluation, false).note!);
    // 2, 2 et 1 : 1,67 ; l'arrondi à 2 n'appartient qu'au N+1.
    const basse = {
      ...d.auto,
      objectifs: Object.fromEntries(
        d.objectifs.map((o, i) => [o.id, { note: ([2, 2, 1] as const)[i]!, resultats: '' }]),
      ),
    };
    expect(noteDeLAgent(d.objectifs, basse, false).parts[0]!.note).toBeCloseTo(5 / 3);
    // Avec une équipe : les capacités managériales à part, comme chez le N+1.
    const avecEquipe = noteDeLAgent(
      d.objectifs,
      { ...d.auto, competences: { ...d.auto.competences, ...manageriales('B') } },
      true,
    );
    expect(avecEquipe.parts.map((p) => [p.part, p.note, p.poids])).toEqual([
      ['objectifs', 3, 40],
      ['competences', 3.6, 40],
      ['manageriales', 3, 20],
    ]);
    // Une capacité managériale sans niveau : la note attend.
    expect(noteDeLAgent(d.objectifs, d.auto, true).note).toBeNull();
  });

  it('le PDF la porte avant le bilan global ; la fiche vierge, ses poids et la place d’écrire', async () => {
    const { textes } = await imprimer(ficheExemple());
    expect(textes.filter((t) => t === 'Note obtenue')).toHaveLength(2);
    expect(textes.indexOf('Note obtenue')).toBeGreaterThan(
      textes.indexOf('SYNTHÈSE DE L’ÉVALUATION'),
    );
    expect(textes.indexOf('Note obtenue')).toBeLessThan(textes.indexOf('Bilan global'));
    expect(textes).toEqual(expect.arrayContaining(['60 %', '40 %', '3,12 / 4']));
    expect(textes).toContain('Compétences techniques et soft skills');
    expect(textes).not.toContain('Capacités managériales');
    // Une personne qui encadre : trois parts, les capacités managériales pour 20 %.
    const base = ficheExemple();
    const manager = await imprimer(
      ficheExemple({
        encadreUneEquipe: true,
        auto: { ...base.auto, competences: { ...base.auto.competences, ...manageriales('A') } },
        evaluation: {
          ...base.evaluation,
          competences: { ...base.evaluation.competences, ...manageriales('B') },
        },
      }),
    );
    expect(manager.textes).toEqual(
      expect.arrayContaining(['Capacités managériales', '20 %', '3 / 4']),
    );
    // 0,4 × 3 + 0,4 × 3,3 + 0,2 × 3.
    expect(manager.textes).toContain('3,12 / 4');
    const vierge = await imprimerLaVierge();
    expect(vierge.textes.filter((t) => t === 'Note obtenue')).toHaveLength(2);
    expect(vierge.textes).toContain('Compétences techniques et soft skills');
    // Les poids sont imprimés (ADR-0337) : plus de « % » seul, devant un blanc.
    expect(vierge.textes).not.toContain('%');
  });
});

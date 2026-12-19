/**
 * La politique de mot de passe — une seule liste, deux lecteurs.
 *
 * L'écran coche ces règles en direct, l'API les revalide. Si les deux
 * divergeaient, la coche verte promettrait ce que l'API refuse (ou l'inverse,
 * plus grave). Ces tests tiennent la liste ET les deux endroits où elle
 * s'applique DIFFÉREMMENT, ce qui est le vrai piège de ce module.
 */
import { describe, expect, it } from 'vitest';
import {
  acceptInvitationSchema,
  passwordDiffersFromEmail,
  passwordDiffersFromGivenNames,
  passwordRulesFor,
  passwordShortfall,
  registerInputSchema,
  PASSWORD_RULES,
} from '@teranga/contracts';

const BON = 'Baobab#Lune26';

describe('ce qui manque au mot de passe', () => {
  it('ne dit rien quand tout est là', () => {
    expect(passwordShortfall(BON)).toBeNull();
  });

  it('nomme chaque manque, dans l’ordre de la liste affichée', () => {
    expect(passwordShortfall('motdepasselong')).toBe(
      'Le mot de passe doit comporter : une majuscule, un chiffre, un caractère spécial.',
    );
  });

  it('compte les caractères, pas les octets — un « é » vaut un caractère', () => {
    // 9 caractères, 11 octets : il en manque un, quoi qu'en dise la longueur en octets.
    expect(passwordShortfall('Éléphan1!')).toContain('10 caractères minimum');
    expect(passwordShortfall('Éléphant1!')).not.toContain('caractères minimum');
  });

  it('accepte l’espace comme caractère spécial', () => {
    expect(passwordShortfall('Lune Bleue 92x')).toBeNull();
  });

  it('refuse un mot de passe courant, même conforme aux autres règles (ADR-0392)', () => {
    for (const courant of ['Teranga2026!', 'Mot De Passe 9', 'Azerty#2026!']) {
      expect(passwordShortfall(courant), courant).toBe(
        'Ce mot de passe se devine trop facilement : choisissez-en un autre.',
      );
    }
  });
});

describe('le mot de passe ne reprend pas l’identifiant', () => {
  it('repère une partie de l’adresse, pas seulement l’adresse entière', () => {
    expect(passwordDiffersFromEmail('kfaye2026!X', 'k.faye@apix.sn')).toBe(false);
    expect(passwordDiffersFromEmail('AwaDiop2026!', 'a.diop@apix.sn')).toBe(false);
  });

  it('ignore la casse', () => {
    expect(passwordDiffersFromEmail('XXDIOPxx99!', 'a.diop@apix.sn')).toBe(false);
  });

  it('laisse passer ce qui ne reprend rien', () => {
    expect(passwordDiffersFromEmail('Teranga2026!', 'k.faye@apix.sn')).toBe(true);
  });

  it('ne s’applique pas à une partie locale trop courte', () => {
    // « ab » se retrouverait dans trop de mots pour que la règle veuille dire
    // quelque chose : à deux caractères, elle ne s'applique pas.
    expect(passwordDiffersFromEmail('Fabuleux2026!', 'ab@apix.sn')).toBe(true);
    // À trois, elle exige seulement que le tout n'y figure pas.
    expect(passwordDiffersFromEmail('Xabcx2026!!', 'abc@apix.sn')).toBe(false);
    expect(passwordDiffersFromEmail('Teranga2026!', 'abc@apix.sn')).toBe(true);
  });

  it('laisse sa place, dans la liste affichée, à la règle du prénom (ADR-0401)', () => {
    const regles = passwordRulesFor('k.faye@apix.sn');
    expect(regles).toHaveLength(PASSWORD_RULES.length + 1);
    expect(regles.at(-1)?.libelle).toBe('Différent de votre prénom');
    expect(regles.at(-1)?.ok('kfaye2026!X')).toBe(false);
  });
});

describe('le mot de passe ne reprend pas le prénom (ADR-0401)', () => {
  it('ne liste plus les mots courants : le serveur seul les refuse', () => {
    expect(PASSWORD_RULES.map((r) => r.libelle)).toEqual([
      '10 caractères minimum',
      'Une majuscule',
      'Une minuscule',
      'Un chiffre',
      'Un caractère spécial',
    ]);
    expect(passwordShortfall('Azerty#2026!')).toBe(
      'Ce mot de passe se devine trop facilement : choisissez-en un autre.',
    );
  });

  it('repère le prénom, sans tenir compte des capitales ni des accents', () => {
    expect(passwordDiffersFromGivenNames('Lamine#2026x', 'Lamine')).toBe(false);
    expect(passwordDiffersFromGivenNames('xxFATOU2026!', 'Fatou')).toBe(false);
    expect(passwordDiffersFromGivenNames('ÏBOU#2026xx', 'Ibou')).toBe(false);
    expect(passwordDiffersFromGivenNames('Baobab#Lune26', 'Lamine')).toBe(true);
  });

  it('vérifie chacun des prénoms du compte', () => {
    for (const prenoms of ['Awa Fatou', 'Awa-Fatou', 'Fatou Awa']) {
      expect(passwordDiffersFromGivenNames('Fatou#2026xx', prenoms), prenoms).toBe(false);
      expect(passwordDiffersFromGivenNames('Baobab#Lune26', prenoms), prenoms).toBe(true);
    }
  });

  it('ne s’applique pas à un prénom de moins de trois lettres', () => {
    expect(passwordDiffersFromGivenNames('Baobab#Al2026', 'Al')).toBe(true);
    expect(passwordRulesFor('Al')).toEqual(PASSWORD_RULES);
    expect(passwordRulesFor('')).toEqual(PASSWORD_RULES);
  });

  it('se coche en direct, à la fin de la liste affichée', () => {
    const regles = passwordRulesFor('Lamine');
    expect(regles.map((r) => r.libelle)).toEqual([
      ...PASSWORD_RULES.map((r) => r.libelle),
      'Différent de votre prénom',
    ]);
    expect(regles.at(-1)?.ok('Lamine#2026x')).toBe(false);
    expect(regles.at(-1)?.ok('Baobab#Lune26')).toBe(true);
  });

  it('refuse l’inscription d’un mot de passe qui reprend le prénom, sur le champ', () => {
    const r = registerInputSchema.safeParse({
      organizationName: 'APIX',
      givenName: 'Lamine',
      familyName: 'ESSAI',
      email: 'lamine@exemple.sn',
      password: 'Lamine#2026x',
    });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.error.issues.map((i) => [i.path[0], i.message])).toContainEqual([
        'password',
        'Le mot de passe ne doit pas reprendre votre prénom.',
      ]);
    }
  });
});

describe('inscription', () => {
  const base = {
    organizationName: 'APIX',
    givenName: 'Ousmane',
    familyName: 'Ba',
    email: 'o.ba@apix.sn',
  };

  it('accepte un mot de passe conforme', () => {
    expect(registerInputSchema.safeParse({ ...base, password: BON }).success).toBe(true);
  });

  it('refuse un mot de passe faible', () => {
    expect(registerInputSchema.safeParse({ ...base, password: 'motdepasselong' }).success).toBe(
      false,
    );
  });

  it('refuse un mot de passe qui reprend l’adresse, et le dit SUR le champ', () => {
    const r = registerInputSchema.safeParse({
      ...base,
      email: 'k.faye@apix.sn',
      password: 'Kfaye2026!!x',
    });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.error.issues.some((i) => i.path[0] === 'password')).toBe(true);
    }
  });
});

describe('acceptation d’invitation', () => {
  /**
   * Asymétrie VOULUE, et c'est pour cela qu'elle est testée : ce champ porte
   * soit le mot de passe qu'on se choisit, soit celui d'un compte qui existe
   * déjà, saisi pour le relier au dossier. Durcir ce schéma interdirait de
   * relier un compte dont le mot de passe est antérieur à la politique. La
   * politique s'applique côté serveur, sur la seule branche qui POSE un mot de
   * passe.
   */
  it('laisse passer un mot de passe ancien, que la politique refuserait', () => {
    expect(acceptInvitationSchema.safeParse({ password: 'ancien' }).success).toBe(true);
  });

  it('refuse tout de même le vide', () => {
    expect(acceptInvitationSchema.safeParse({ password: '' }).success).toBe(false);
  });
});

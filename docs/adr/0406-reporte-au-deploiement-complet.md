# ADR-0406 : Reporté au déploiement de la plateforme complète : la CNI et le RIB liés à leur dossier, le changement de la clé de chiffrement

**Statut** : acceptée · 2026-12-17

## Contexte

Seule l'évaluation annuelle se déploie pour l'instant, en mode campagne
(ADR-0211) ; la plateforme complète (dossiers des agents, rémunérations,
paie) viendra ensuite. L'audit de production a laissé deux points de
chiffrement. La direction de projet les reporte à ce second déploiement :
ils s'écrivent ici pour ne pas se perdre.

**La CNI et le RIB ne sont pas liés à leur dossier.** Le numéro de la pièce
d'identité (`persons.national_id_encrypted`) et le RIB
(`remunerations.rib_chiffre`) sont chiffrés en AES-256-GCM par
`EncryptionService.encrypt`, avec la clé maîtresse elle-même et sans
données associées. Un chiffré recopié d'un dossier sur un autre se
déchiffre encore : qui peut écrire dans la base peut faire paraître la
pièce ou le RIB d'une personne sur le dossier d'une autre, et détourner
ainsi un virement de salaire. Les pièces déposées et les candidatures, elles,
passent déjà par `chiffrerOctets` et `chiffrerTexte` : une clé par usage,
et leur place (organisation, table, ligne, colonne) authentifiée avec eux.

**La clé de chiffrement ne peut pas changer.** Une seule clé maîtresse,
`DATA_ENCRYPTION_KEY`, dont les clés d'usage sont dérivées (`…:v1`), comme
celle des copies du navigateur (ADR-0404). Rien ne permet d'en introduire
une nouvelle et de re-chiffrer l'existant : si elle fuit, ce qu'elle
protège reste lisible avec elle. La cible est écrite au chapitre 04 de
l'architecture : un chiffrement d'enveloppe, une clé de données par
organisation, chiffrée par une clé maîtresse dans le gestionnaire de clés,
et la version de la clé portée par chaque chiffré.

## Décision

- Les deux points se traitent avant le déploiement de la plateforme
  complète, qui ne s'ouvre pas sans eux.
- **La CNI et le RIB** passent à `chiffrerTexte`, usage `dossiers`, leur
  place (organisation, table, ligne, colonne) authentifiée avec eux ; un
  script re-chiffre l'existant, comme `chiffrer-pieces.ts` pour les pièces,
  puis l'ancien format est refusé.
- **Le changement de clé** : la version de la clé dans chaque chiffré, la
  lecture sous l'ancienne et la nouvelle le temps du passage, un script qui
  re-chiffre tout, puis le retrait de l'ancienne. La procédure s'écrit et se
  répète sur une base d'essai avant de servir.
- **D'ici là, `DATA_ENCRYPTION_KEY` ne change pas.** Changée sans
  re-chiffrement, elle rendrait illisibles les comptes de l'« Évaluation des
  Directeurs » (ADR-0328) ; les copies du navigateur, elles, s'effacent
  seulement (ADR-0404). Elle se garde dans le gestionnaire de secrets, avec
  une sauvegarde hors du serveur : perdre la clé, c'est perdre ce qu'elle
  chiffre.

## Conséquences

- Pendant le déploiement de l'évaluation seule, le risque du premier point
  reste ouvert pour qui peut écrire dans la base, dès que ces champs sont
  remplis : l'import du personnel lit les colonnes « Numéro CNI » et
  « RIB » quand le classeur les porte. La campagne ne s'en sert jamais : un
  classeur sans ces deux colonnes suffit à l'évaluation, et laisse ces
  champs vides.
- Une fuite de la clé, d'ici là, ne se répare pas par un changement de
  clé : elle demande d'abord la procédure ci-dessus.
- Revenir sur ce report demande un nouvel ADR.

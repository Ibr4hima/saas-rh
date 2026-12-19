# ADR-0399 : La clé d'accès, obligatoire pour l'administration et la DCH

**Statut** : acceptée · 2026-12-17

## Contexte

L'ADR-0009 promettait une double authentification aux comptes qui voient
tout ; elle n'a jamais été construite. Un mot de passe deviné, réutilisé ou
hameçonné ouvrait donc un compte d'administration, ou celui d'un membre de
la DCH, avec tout ce que ces comptes lisent : dossiers, CNI et RIB,
évaluations.

La clé d'accès existe depuis l'ADR-0247, facultative : Face ID, Touch ID,
l'empreinte, Windows Hello ou le code de l'appareil. Elle réunit deux
preuves, l'appareil et la personne qui le déverrouille, et ne se laisse pas
hameçonner : elle ne répond qu'au site qui l'a créée.

Décision de l'audit de production : la clé d'accès obligatoire pour
l'administration et la DCH, sans code de secours ; chaque personne
concernée a un appareil compatible.

## Décision

**Qui** : le rôle d'administrateur, la personne qui dirige la DCH, et tout
membre à qui la DCH confie une habilitation (`compteAPrivileges`,
contrats).
Un agent se connecte comme avant.

**Chaque session sait ce qui l'a ouverte** (migration 0170, `sessions.preuve`) :
la clé d'accès ; le courriel, c'est-à-dire le code ou le lien reçu puis le
mot de passe ; ou le mot de passe seul. Les sessions d'avant restent sans
preuve, et valent le mot de passe seul.

**Le mot de passe seul n'ouvre plus ces comptes** : juste, il reçoit
`auth.cle_exigee` et aucune session, avec ce qu'il faut faire. Avec une
clé : « Connectez-vous avec votre clé d’accès ». Sans clé : passer par
« Mot de passe oublié ? », dont le code (agents) ou le lien
(administration) mène à sa création.

**Venue du courriel, la session sert à créer la clé.** Le code puis le
nouveau mot de passe, l'invitation, ou le lien de réinitialisation, qui
pour ces comptes ouvre désormais une session au lieu de renvoyer à la
connexion. La session porte `cleDAcces: 'a_creer'` ; l'écran de la clé est
obligatoire, sans « Plus tard ». La clé créée, la session la porte, et la
personne continue sans se reconnecter.

**Sans sa clé, une session n'ouvre que son compte** (`/me`) et la
déconnexion ; venue du courriel, la création de la clé en plus. Partout
ailleurs : 403 `auth.cle_exigee`, dans la garde de session comme dans la
porte des corps, avant de lire un fichier (`common/cle-exigee.ts`). Côté
site, une session du seul mot de passe (`a_presenter`) se ferme, et
l'écran de connexion dit pourquoi ; celle du courriel mène à la clé.

**L'écran de connexion de l'administration présente la clé**, comme celui
des agents : « Se connecter avec une clé d’accès ». Un navigateur qui ne
sait pas en créer le dit, au lieu de laisser passer.

## Conséquences

- Un mot de passe volé n'ouvre plus aucun compte d'administration ou de la
  DCH : il faut aussi l'appareil, et la personne qui le déverrouille.
- La boîte aux lettres devient la porte de secours : qui la tient peut créer
  une clé. Elle mérite la même protection (double authentification de la
  messagerie).
- Un appareil perdu se remplace par « Mot de passe oublié ? » : le nouveau
  mot de passe retire les anciennes clés (ADR-0288), une nouvelle se crée.
  Créer deux clés (un ordinateur et un téléphone) évite d'en arriver là.
- Une personne qui reçoit une habilitation de la DCH en cours de session
  voit sa session se fermer, et se reconnecte avec sa clé.
- Au premier déploiement, chaque compte d'administration et de la DCH passe
  une fois par « Mot de passe oublié ? » pour créer sa clé ; le premier
  compte d'administration aussi, juste après sa création.
- Les tests qui ouvraient ces comptes par mot de passe ouvrent désormais une
  session de clé, ou attendent le refus.

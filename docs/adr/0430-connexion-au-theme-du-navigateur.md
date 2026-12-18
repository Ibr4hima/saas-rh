# ADR-0430 : Les écrans de la connexion suivent le thème ; en sombre, le logo en blanc

**Statut** : acceptée · 2026-12-18 · révise les ADR [0187](0187-connexion-a-la-charte.md) et [0282](0282-polices-et-theme-sans-saut.md) sur le clair imposé

## Contexte

Les écrans d'avant le compte restaient toujours en clair (ADR-0187), quel
que soit le thème choisi dans l'application ; la déconnexion repassait au
clair dès le geste (ADR-0282). La DCH veut le mode sombre sur la
connexion, l'inscription et les écrans voisins, et, en sombre, le logo de
l'APIX en blanc : dans ses couleurs, il se lit mal sur le fond sombre.

## Décision

**Les écrans d'avant le compte suivent le thème gardé dans ce
navigateur**, comme l'application : la connexion des agents et celle de
l'administration, la première connexion et le code, le mot de passe oublié
ou à refaire, l'inscription, l'invitation, les clés d'accès du compte. Le
thème est celui choisi dans l'application (« Mode sombre », dans le menu du
compte) ; à défaut, le clair. Le script d'amorçage le pose dès le premier
pixel : rien ne clignote.

**En sombre, le logo de l'APIX passe au blanc**, comme dans la barre de
l'application ; en clair, il garde ses couleurs.

**La déconnexion garde le thème** : depuis l'application en sombre,
l'écran de connexion arrive en sombre.

**Les pages publiques restent en clair** : une offre d'emploi et la
vérification d'un certificat, vues par des personnes extérieures
(ADR-0187, ADR-0188).

## Conséquences

- Dans un navigateur qui n'a jamais choisi de thème, ces écrans restent en
  clair : le choix se fait dans l'application, pas sur ces écrans.
- Les motifs de la charte (les ondulations, le liseré du pied) restent dans
  les deux thèmes.

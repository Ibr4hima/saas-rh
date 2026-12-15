# ADR-0354 : L'adresse professionnelle se tape sans « @ » : la partie locale seule

**Statut** : acceptée · 2026-12-15 · révise l'[ADR-0204](0204-connexion-par-code.md)

## Contexte

Sur les écrans de connexion, le champ de l'adresse professionnelle porte
déjà « @apix.sn » à droite : seule la partie avant « @ » se saisit
(ADR-0204, ADR-0230). Le champ acceptait pourtant « @ » tapé à la main :
« @apix » s'y écrivait, à côté du domaine affiché. Seule une adresse de
l'APIX collée en entier y perdait son domaine. L'APIX veut que l'on ne
puisse taper que la partie locale, à la connexion comme à la première
connexion.

## Décision

- **« @ » ne s'écrit pas.** Tapé au bout du champ ou au milieu, il est
  ignoré ; le curseur reste à sa place.
- **Le domaine tapé à la suite non plus.** Qui tape son adresse entière par
  habitude, « m.cisse@apix.sn », obtient « m.cisse » : après « @ », la
  suite de « apix.sn » ne s'écrit pas. Un autre caractère, ou une sortie du
  champ, met fin à cette suite.
- **Une adresse collée laisse sa partie locale**, quel que soit son
  domaine : « M.Cisse@apix.sn », « mailto:m.cisse@apix.sn » ou « Mariama
  Cissé <m.cisse@apix.sn> » donnent « m.cisse ».
- **Seuls les caractères d'une adresse s'écrivent** : lettres, chiffres,
  « . », « _ », « - », « + », « % » et « ' », ceux que l'import admet
  (ADR-0158). Les majuscules passent en minuscules, les accents tombent
  (« é » donne « e ») ; les espaces et le reste ne s'écrivent pas.
- **Sur les trois écrans qui demandent l'adresse** : la connexion, la
  première connexion et le mot de passe oublié, qui partagent le même champ.

## Conséquences

- La règle vit dans les contrats (`partieLocaleDe`,
  `saisieDeLaPartieLocale`), testée à part de l'écran.
- Une adresse d'un autre domaine n'atteint plus le serveur depuis ces
  écrans ; le serveur la refuse toujours si elle lui arrive (ADR-0204).
- Le champ de l'adresse des fiches employés, dans la plateforme complète,
  ne change pas : il ne garde déjà que ce qui précède « @ ».

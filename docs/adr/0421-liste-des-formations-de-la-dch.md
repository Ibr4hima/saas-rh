# ADR-0421 : Les besoins en formation, cochés dans la liste de la DCH

**Statut** : acceptée · 2026-12-18 · révise l'[ADR-0385](0385-catalogue-des-formations.md) pour le contenu du catalogue et sa saisie, et l'[ADR-0386](0386-classeur-de-la-synthese.md) pour les colonnes « Thème » du classeur

## Contexte

Depuis l'ADR-0385, le N+1 choisit les besoins en formation de l'agent dans
un catalogue de 248 formations rangées en 20 thèmes. Il y cherche par mots,
dans un champ où il tape. La DCH a revu cette liste et fournit la sienne,
plus courte. Elle veut aussi que la personne se contente de choisir : rien
ne s'écrit, pas même pour chercher. Les familles et les thèmes aident à
parcourir la liste, mais ne doivent se lire nulle part ailleurs : ni sur la
page, ni sur la fiche, ni dans le fichier Excel.

## Décision

**La liste de la DCH remplace le catalogue** : 124 formations en 19
thèmes, avec les libellés exacts de la DCH.

- **Formations transversales** (13 thèmes) : communication et efficacité
  professionnelle, langues, management et leadership, gestion de projet,
  bureautique et outils numériques, informatique et systèmes
  d'information, finance, comptabilité et fiscalité, audit, contrôle
  interne et risques, droit et affaires juridiques, achats, marchés
  publics et logistique, ressources humaines, qualité, stratégie et
  performance, communication institutionnelle et marketing.
- **Métiers de l'investissement et des grands travaux** (6 thèmes) :
  promotion de l'investissement, création d'entreprise et guichet unique,
  accompagnement et facilitation de l'investissement, zones économiques
  spéciales et parcs industriels, grands travaux et infrastructures,
  sauvegardes environnementales et sociales.

Le thème « Santé et sécurité au travail » disparaît.

**Une liste déroulante, sans champ où écrire.** Sous les formations
retenues, le bouton « Choisir une formation » ouvre la liste dans la page,
rangée par famille puis par thème. Chaque formation s'y coche ou s'y
décoche, et la liste reste ouverte pour en cocher une autre. Elle se
parcourt aussi au clavier : flèches, début et fin, page suivante et
précédente, Entrée ou Espace pour cocher, Échap pour fermer ; taper les
premières lettres d'une formation y conduit, sans rien afficher. Le
compteur dit combien sont retenues sur six. À six, les autres formations
se grisent et une phrase invite à en décocher une.

**Les familles et les thèmes ne se lisent que dans la liste.** Les
formations retenues s'affichent numérotées, par leur seul intitulé, et se
retirent d'un clic sur la croix. La lecture chez l'agent, le N+2 et la
DCH, et le PDF de la fiche n'impriment que l'intitulé, comme avant. Le
classeur de la synthèse perd ses deux colonnes « Thème » : la feuille
« Formations » garde Formation souhaitée, Récurrence et Bénéficiaires, la
feuille « Formations par agent » commence par la formation puis
l'agent.

**Le serveur refuse toujours** une formation hors de la liste (422,
`campagne.formation_hors_catalogue`), au brouillon comme à la
transmission, avec le message « … n'est pas dans la liste des
formations. ».

## Conséquences

- Pas de migration : la fiche garde ses formations par leur intitulé.
- Une formation retenue avant ce changement et qui n'est plus dans la
  liste reste sur la fiche, à l'écran, dans le PDF et dans le classeur. Le
  serveur l'accepte encore, puisqu'elle y est déjà ; elle se retire comme
  les autres, mais ne peut plus se cocher de nouveau.
- La mention « Hors catalogue » disparaît de l'écran avec les thèmes.
- La campagne simulée choisit ses formations dans la nouvelle liste.
- La liste reste la même d'un client à l'autre et ne change que dans le
  code, par un ADR (ADR-0385).

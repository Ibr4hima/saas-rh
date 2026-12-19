# ADR-0385 : Les besoins en formation, choisis dans un catalogue

**Statut** : acceptée · 2026-12-16 · révise l'[ADR-0357](0357-formations-sans-justification.md) pour la saisie des besoins en formation

## Contexte

Le N+1 écrivait les besoins en formation de l'agent, une ligne par
formation, sans justification (ADR-0357). Chaque N+1 nommait la même
formation à sa façon : « Anglais », « Anglais professionnel », « Cours
d'anglais ». La synthèse de la DCH réunit les besoins par intitulé
(ADR-0367) : des intitulés écrits à la main se comptent mal. L'APIX veut
proposer une liste très complète, où le N+1 trouve à coup sûr la
formation recherchée : les formations demandées partout (prise de parole
en public, anglais professionnel, gestion de projet…) et celles de son
cœur de métier, la promotion de l'investissement et les grands travaux.

## Décision

**Un catalogue de 248 formations**, rangées en 20 thèmes et en deux
familles, dans les contrats :

- **Formations transversales** (14 thèmes) : communication et efficacité
  professionnelle, langues, management et leadership, gestion de projet,
  bureautique et outils numériques, informatique et systèmes
  d'information, finance, comptabilité et fiscalité, audit, contrôle
  interne et risques, droit et affaires juridiques, achats, marchés
  publics et logistique, ressources humaines, qualité, stratégie et
  performance, communication institutionnelle et marketing, santé et
  sécurité au travail.
- **Métiers de l'investissement et des grands travaux** (6 thèmes) :
  promotion de l'investissement, création d'entreprise et guichet unique,
  accompagnement et facilitation de l'investissement, zones économiques
  spéciales et parcs industriels, grands travaux et infrastructures,
  sauvegardes environnementales et sociales.

Un intitulé ne s'écrit qu'une fois dans le catalogue : c'est lui que la
fiche garde, et que la synthèse compte.

**Sur la fiche**, la carte « Besoins en formation » ne propose plus de
case à écrire. Le N+1 cherche dans le catalogue, par mots, sans accents ni
casse (« fidic », « negociation », « zone ») ; la liste s'ouvre sous le
champ, rangée par famille puis par thème, et se parcourt au clavier comme
à la souris. Une formation choisie s'ajoute à la liste numérotée, avec son
thème, et ne se propose plus ; elle se retire d'un clic. Six formations
au plus, comme avant.

**Le serveur refuse** une formation hors du catalogue (422,
`campagne.formation_hors_catalogue`), au brouillon comme à la
transmission.

## Conséquences

- Pas de migration : la fiche garde ses formations par leur intitulé. Une
  formation écrite à la main avant le catalogue, déjà sur la fiche, se
  relit et se garde à l'enregistrement, marquée « Hors catalogue » à
  l'écran ; elle se retire comme les autres.
- La lecture chez l'agent, le N+2 et la DCH, le PDF et la fiche vierge
  ne changent pas : ils impriment les intitulés.
- La campagne simulée choisit ses formations dans le catalogue.
- Le catalogue s'enrichit dans le code, par un ADR : il est le même d'un
  client de la plateforme à l'autre.

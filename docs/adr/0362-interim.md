# ADR-0362 : L'intérim d'une unité sans responsable

**Statut** : acceptée · 2026-12-15 · précise les ADR [0034](0034-n-plus-un-des-chefs-d-unite.md), [0178](0178-services-sous-un-departement.md) et [0179](0179-organigramme-avant-l-import.md)

## Contexte

Une unité perd parfois son responsable sans qu'un successeur soit nommé :
la Direction des Grands Travaux n'a plus de directeur, et une personne qui
dirige déjà un département de la direction en assure l'intérim. Cette
personne occupe donc deux postes. L'organigramme ne connaissait que le
responsable en titre : à l'import, la DCH devait laisser l'unité « Non
désignée », ses agents relevant du DG en attendant, ou mettre à sa tête une
personne qui y perdait son poste.

## Décision

- **L'intérim se tient à côté du responsable** :
  `org_units.interim_employee_id` (migration 0166). Il ne vaut que pour une
  unité sans responsable, hors du sommet, et une personne n'assure qu'un
  intérim à la fois.
- **N'importe quel agent en activité peut l'assurer**, quelle que soit sa
  direction, même à la tête d'une autre unité. Pas un stagiaire ; pas le DG,
  qui couvre déjà les directions sans tête.
- **Pour la chaîne, l'intérim tient lieu de responsable** (ADR-0178) : les
  agents qui relevaient d'office de la tête de l'unité, ou du DG en
  attendant, relèvent de la personne qui assure l'intérim, comme les chefs
  des unités dessous (règle 3 bis, ADR-0034). Un N+1 venu d'une autre
  direction par l'intérim n'est pas une anomalie.
- **Le poste ne change pas** : l'intérim ne s'écrit pas dans les
  affectations. Les documents de la personne portent son poste officiel, et
  son propre N+1 reste celui de ce poste.
- **La fin de l'intérim** : désigner un responsable y met fin dans la même
  écriture, et l'unité suit le responsable. Retiré sans successeur,
  l'intérim rend au DG la direction sans tête. Un départ attend qu'on y
  mette fin ; la fin du contrat y met fin sans autre geste.
- **À l'import** (ADR-0179), sous le choix du responsable d'une unité sans
  responsable, une case « Intérimaire » : cochée, le champ cherche dans tout
  le personnel, par nom, matricule ou poste. L'intérim se confie après les
  responsables et figure parmi les désignations : « Intérim de la Direction
  des Grands Travaux ».
- **Dans l'organigramme**, le bloc de l'unité dit « Intérim : » suivi du nom,
  sa fenêtre « Responsable par intérim » avec le poste officiel, et la même
  case sous « Désigner un responsable » confie l'intérim ou y met fin.

## Conséquences

- Le poste de responsable, la passation, les droits de la tête de la DCH et
  l'Évaluation des Directeurs ne connaissent que le responsable en titre.
- Les visas des congés et les évaluations suivent le N+1 : pendant
  l'intérim, ils vont à la personne qui l'assure.

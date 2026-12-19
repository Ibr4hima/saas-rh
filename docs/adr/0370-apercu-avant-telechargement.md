# ADR-0370 : « Télécharger » ouvre l'aperçu de la fiche ; la fiche de la DCH sans l'étape du N+2

**Statut** : acceptée · 2026-12-16 · révise les ADR [0268](0268-telechargement-par-l-agent.md) et [0279](0279-telechargement-par-le-n1-et-le-n2.md) ; étend l'ADR [0350](0350-telecharger-sur-le-bandeau.md)

## Contexte

Sur l'auto-évaluation, « Télécharger » ouvre d'abord la fiche en aperçu,
puis l'enregistre au besoin (ADR-0350). Ailleurs dans la campagne, le
même bouton enregistrait le PDF tout de suite : sur « Mon évaluation » de
l'agent (ADR-0268), sur la fiche de l'équipe du N+1 et sur celle du N+2
(ADR-0279), et sur la fiche que lit la DCH. Cette dernière montrait aussi,
entre l'évaluation par le N+1 et la transmission à la DCH, une étape
« Commentaires du N+2 ».

## Décision

- **Partout, « Télécharger » montre d'abord la fiche.** Un clic ouvre la
  fenêtre de l'aperçu, la fiche en PDF à la largeur de la fenêtre ;
  « Télécharger », au pied de la fenêtre, l'enregistre, et « Fermer » la
  referme sans rien enregistrer. C'est la fenêtre de l'auto-évaluation
  (ADR-0350), sur les quatre pages : « Mon évaluation », la fiche de
  l'équipe, celle du N+2 et celle de la DCH. Le titre de la fenêtre dit la
  fiche : « Mon évaluation 2026 » pour l'agent, « Fiche d'évaluation 2026 ·
  Prénom NOM » ailleurs.
- Le bouton qui enregistrait sans aperçu quitte le code. Le dossier de
  l'agent ouvrait déjà ses fiches dans une fenêtre (ADR-0313) : il ne change
  pas.
- **La fiche de la DCH** garde trois étapes : l'auto-évaluation,
  l'évaluation par le N+1 et la transmission à la DCH. Les commentaires
  reçus du N+2 se lisent toujours dans la fiche.

## Conséquences

- Le PDF se lit avant d'être enregistré ; son contenu ne change pas.
- Une fiche qui ne passe pas par le N+2 et une fiche commentée montrent la
  même bande d'étapes.

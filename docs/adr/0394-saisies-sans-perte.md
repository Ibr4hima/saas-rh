# ADR-0394 : Des saisies qui ne se perdent pas, et des pages qui disent quoi faire

**Statut** : acceptée · 2026-12-17

## Contexte

L'audit de production a suivi une saisie de bout en bout, de la première
frappe à la déconnexion. Il a trouvé :

- **« Mon évaluation » partait d'une copie périmée.** Les quatre autres
  pages de saisie attendent la fiche relue à l'ouverture (ADR-0280) ; celle
  de l'agent prenait ce que le navigateur gardait de la visite précédente.
  Revenu sur la page quelques minutes plus tard, l'agent voyait ses
  commentaires d'avant, et la validation, définitive, pouvait partir avec eux.
- **La déconnexion effaçait ce qui n'avait pas pu partir.** Elle enregistre
  d'abord ce qui attend (ADR-0291) ; si l'enregistrement échouait (réseau
  coupé), elle effaçait quand même la copie gardée dans le navigateur, et la
  saisie avec elle. Le message prévu pour l'écran de connexion n'y était
  jamais lu.
- **Une session terminée ne se disait pas.** Après une longue inactivité,
  la page de connexion s'ouvrait sans un mot ; une lecture refusée faute de
  session laissait même la page sur son refus. Le compte d'administration
  était renvoyé sur l'écran des agents, où il ne peut pas se connecter.
- **Une page qui ne se lisait pas restait en panne** : pas de « Réessayer »,
  et parfois « Erreur 502 » pour tout titre, quand une passerelle répondait à
  la place du serveur.
- **Un bouton grisé sans explication.** « Transmettre » attend que tout
  l'obligatoire soit rempli, sans dire ce qui manque (la liste a été retirée
  de la barre, ADR-0254).

## Décision

**« Mon évaluation » attend la fiche relue à l'ouverture**, comme les autres
pages de saisie.

**La déconnexion ne perd rien en silence.** Si ce qui attend ne part pas, la
session reste ouverte et le menu le dit : « Votre dernière saisie n’est pas
encore enregistrée : vérifiez la connexion, puis réessayez. Vous déconnecter
maintenant la perdrait. » « Se déconnecter » réessaie ; « Se déconnecter
quand même » part, et l'écran de connexion rappelle ce qui a été perdu. Le
geste en cours, le bouton ne se clique pas deux fois.

**Une session terminée se dit.** Une lecture ou un geste refusés faute de
session font relire `/me` ; une session qui avait servi dans l'onglet mène
alors à l'écran de connexion avec « Votre session a pris fin : reconnectez-
vous pour reprendre là où vous en étiez. » La reconnexion ramène à la page,
et la saisie gardée dans le navigateur y reprend. Une déconnexion voulue
(dans cet onglet ou un autre) n'affiche rien. Le compte d'administration
retrouve son écran de connexion (ADR-0210), à la déconnexion comme à la fin
de sa session.

**Les pages de la campagne qui ne se lisent pas offrent « Réessayer »**
quand l'échec peut passer (réseau, serveur, attente) ; un refus (fiche hors
du périmètre, introuvable) ne le propose pas, puisqu'il ne changerait pas.
Une réponse sans corps de l'API se dit en phrase : « Le serveur ne répond
pas pour l’instant. », « Trop de demandes à la fois : réessayez dans un
instant. ».

**Le bouton grisé répond** : touché alors que la fiche est incomplète, il
affiche sous l'état de l'enregistrement « Il reste à compléter : … », les
trois premiers manques puis le compte des autres. Rien ne s'affiche d'office
(ADR-0254) ; la phrase se retire une fois tout rempli.

## Conséquences

- La validation de l'agent part toujours de ses commentaires tels que le
  serveur les garde.
- Se déconnecter sans réseau demande un second geste, explicite.
- Reste ouvert : deux onglets ou deux appareils ouverts sur la même saisie
  s'écrasent encore l'un l'autre, le dernier enregistrement l'emporte. La
  version de la saisie le traite à part (ADR-0395).

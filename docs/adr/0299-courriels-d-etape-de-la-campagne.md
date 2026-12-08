# ADR-0299 : Un courriel à chaque étape de la campagne, à qui doit agir ensuite

**Statut** : acceptée · 2026-12-07 · complète l'[ADR-0015](0015-courriels-sortants.md)

## Contexte

Pendant la campagne d'évaluation, la plateforme n'envoyait qu'un courriel :
le code de connexion. Pour savoir qu'une étape attendait, il fallait
ouvrir la plateforme : le N+1 ne savait pas qu'une auto-évaluation était
arrivée, ni l'agent que son évaluation était prête à valider. L'APIX veut
qu'à chaque étape, la personne concernée soit prévenue par courriel.

## Décision

**Un courriel à chaque étape, à la personne qui doit agir ensuite**, à son
adresse professionnelle :

| Étape                                          | Destinataire | Objet                                                        |
| ---------------------------------------------- | ------------ | ------------------------------------------------------------ |
| L'agent transmet son auto-évaluation           | le N+1       | « Moussa Sarr vous a transmis son auto-évaluation »          |
| Le N+1 transmet l'évaluation pour signature    | l'agent      | « Votre évaluation est à valider »                           |
| Le N+1 envoie aussi la fiche au N+2 (ADR-0278) | le N+2       | « Fiche d'évaluation de Moussa Sarr à commenter »            |
| Le N+2 transmet ses commentaires               | le N+1       | « Commentaires de Cheikh Mbaye sur la fiche de Moussa Sarr » |
| L'agent valide son évaluation                  | le N+1       | « Moussa Sarr a validé son évaluation »                      |

**Le courriel dit l'étape en une phrase**, avec un bouton vers la page où
agir : la fiche de l'agent pour le N+1, « Mon évaluation » pour l'agent, la
fiche à commenter pour le N+2. Rien de l'évaluation elle-même : elle se lit
sur la plateforme, après connexion. Il dit aussi ce qui aide à agir :

- à l'agent, la date limite de validation, la fin de la période ;
- au N+1, après la validation ou les commentaires, si la fiche peut partir
  à la DCH ou ce qu'elle attend encore ;
- après une reprise (ADR-0296), que l'auto-évaluation a été modifiée et
  transmise à nouveau.

**Le courriel suit l'étape.** Il se met en file dans la transaction de
l'étape (ADR-0015) et remplace celui de la même étape qui attend encore.
Au moment de partir, il ne part pas si l'étape ne tient plus : une
auto-évaluation reprise, une fiche remise à zéro, une fiche déjà transmise
à la DCH. Une personne qui n'est plus en activité, ou sans adresse
professionnelle, ne reçoit rien, et l'étape passe quand même.

**L'habit est celui des autres courriels** (ADR-0015), à la charte de
l'APIX, avec le surtitre « Évaluation annuelle 2026 ».

## Conséquences

- Sans serveur de courrier configuré, rien ne part, comme pour les autres
  courriels.
- La transmission d'une fiche à la DCH ne la prévient pas fiche par fiche.
- Une adresse professionnelle manquante ou fausse prive la personne de ses
  courriels : l'administration la corrige dans le dossier.

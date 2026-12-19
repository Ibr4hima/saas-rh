# ADR-0382 : Préoccupations et souhaits : missions et compétences à développer en deux questions

**Statut** : acceptée · 2026-12-16 · révise l'[ADR-0238](0238-reponses-oui-non-et-puces.md) pour les questions des souhaits

## Contexte

La carte « Préoccupations et souhaits » de l'auto-évaluation posait quatre
questions obligatoires (ADR-0238, ADR-0345). L'une mêlait deux sujets :
« Quelles missions vous conviennent le mieux, et lesquelles
souhaiteriez-vous développer ? ». Une autre, « Y a-t-il des compétences ou
des qualités qui ne sont pas assez exploitées dans votre poste ? », se
répondait par oui ou par non, puis en puces. L'APIX veut séparer les
missions du poste et les compétences à développer, et ne plus poser la
question des compétences peu exploitées.

## Décision

La carte pose désormais, dans cet ordre, deux par deux :

1. « Comment envisagez-vous votre avenir professionnel ? (Évolution,
   mobilité…) », inchangée ;
2. « Quelles missions en lien avec votre poste actuel vous conviennent le
   mieux ? », en puces ;
3. « Quelles compétences souhaiteriez-vous développer conformément à votre
   projet professionnel ? », en puces ;
4. « Quelles sont les principales difficultés ou contraintes que vous
   rencontrez dans votre travail ? », inchangée.

Les quatre restent obligatoires, marquées d'un astérisque. Les deux
nouvelles se répondent en puces, comme l'ancienne question des missions :
une puce écrite au moins. L'avancement compte toujours six questions. Sans
réponse à la troisième, la transmission est refusée, et le message de ce
qui manque nomme « les compétences à développer ».

« Y a-t-il des compétences ou des qualités qui ne sont pas assez exploitées
dans votre poste ? » disparaît, avec son choix oui ou non : du formulaire,
de sa lecture chez l'agent, le N+1, le N+2 et la DCH, et du PDF de la
fiche, vierge comprise. L'auto-évaluation ne garde qu'un choix oui ou non,
celui des difficultés rencontrées dans les tâches.

Le formulaire, la lecture et le PDF suivent la liste des questions du
contrat : le changement tient dans le contrat, sans toucher aux écrans.

## Conséquences

- Pas de migration : l'auto-évaluation est gardée en JSON. La réponse à
  l'ancienne question des missions se relit sous la première des deux
  nouvelles questions, qui garde sa clé. La seconde, une clé nouvelle, se
  lit vide dans une auto-évaluation écrite avant : « Non renseigné » à
  l'écran, « Néant » sur le PDF. Une reprise de cette auto-évaluation
  demande d'y répondre avant de la transmettre de nouveau.
- La réponse sur les compétences peu exploitées ne se relit plus. Elle
  reste en base jusqu'au prochain enregistrement de l'auto-évaluation, qui
  la retire, comme « Autres commentaires » (ADR-0345).
- La campagne simulée et les fiches d'exemple des tests répondent à la
  nouvelle question. Les tests vérifient le message de ce qui manque, la
  relecture d'une auto-évaluation écrite avant et les réponses relues.

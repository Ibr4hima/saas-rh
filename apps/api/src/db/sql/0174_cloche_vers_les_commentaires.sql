-- « Votre évaluation est à valider », dans la cloche de l'agent, mène à la
-- question des commentaires, au bas de son évaluation, comme « Valider mon
-- évaluation » de l'accueil (ADR-0437, ADR-0447). Les annonces déjà dans
-- les cloches suivent : elles menaient en haut de la page.
SET lock_timeout = '5s';

UPDATE notifications
   SET link = '/evaluation-annuelle/mon-evaluation#commentaires'
 WHERE type = 'campagne.evaluation_a_valider'
   AND link = '/evaluation-annuelle/mon-evaluation';

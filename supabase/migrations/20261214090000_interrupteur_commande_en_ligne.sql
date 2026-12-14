-- SF-PIVOT-003, lot 1 : la commande en ligne et la livraison sont fermées. Interrupteur COUPÉ par défaut ; rien n'est supprimé.
insert into fonctionnalites (cle, libelle, description, groupe, ordre, active) values
  ('commande_en_ligne', 'Commande en ligne et livraison', 'Coupé, aucune commande ne peut être créée (livraison, à emporter, à table, saisie en salle) et les écrans de commande sont masqués. Les commandes déjà passées restent suivies et traitées.', 'restaurant', 91, false)
on conflict (cle) do nothing;

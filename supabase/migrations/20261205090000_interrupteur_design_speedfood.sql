-- Interrupteur du nouveau design Speedfood (variante D, 05/12/2026). Créé COUPÉ : le parcours client garde son design actuel jusqu'à la
-- bascule décidée par le super administrateur dans `/system/mises-a-jour`. Le code lit cette clé de façon stricte : sans cette ligne, ou si la
-- lecture échoue, le design actuel reste affiché.

insert into fonctionnalites (cle, libelle, description, groupe, ordre, active) values
  ('design_speedfood', 'Nouveau design Speedfood', 'Allumé, tout le parcours client du site passe au nouveau design (variante D) d''un coup. Coupé, le design actuel reste affiché pour tous ; seul un super administrateur peut le voir en aperçu.', 'public', 100, false)
on conflict (cle) do nothing;

-- Direction Mangue (prompt maître, lot 2) : le fond de page passe de #FFF6ED à #FFF8E7, la crème de la direction.
-- Les jetons semés vivent en base (design_tokens) : la valeur du site est mise à jour ici, globals.css et le
-- repli du code portent la même valeur. Aucun autre jeton n'est touché.
-- La garde des jetons (trg_garde_jetons_design) refuse toute écriture hors rôle de service : la migration,
-- qui tourne avec le rôle d'administration de la base, la suspend le temps de cette seule mise à jour puis la rétablit.
alter table public.design_tokens disable trigger trg_garde_jetons_design;
update public.design_tokens
set valeur = '#fff8e7'
where portee = 'site' and cle = 'couleur.creme';
alter table public.design_tokens enable trigger trg_garde_jetons_design;

-- Vérification finale (même transaction) : la valeur doit être la nouvelle crème, sinon tout est annulé.
do $$
begin
  if not exists (select 1 from public.design_tokens where portee = 'site' and cle = 'couleur.creme' and valeur = '#fff8e7') then
    raise exception 'Fond Mangue : la mise à jour du jeton couleur.creme n''a pas eu lieu.';
  end if;
end $$;

-- Modelo de checklist usa as mesmas permissões do Diário/Relatório de Visitas.
do $$
declare
 definition text := pg_get_functiondef('engefex_private.owners(text[])'::regprocedure);
 visit_rule text := 'when ''visitReports'' then array[''diary'']';
 template_rule text := 'when ''visitChecklistTemplates'' then array[''diary'']';
begin
 if strpos(definition, template_rule) > 0 then return; end if;
 if strpos(definition, visit_rule) = 0 then raise exception 'Regra de acesso a visitas ausente'; end if;
 execute replace(definition, visit_rule, visit_rule || ' ' || template_rule);
end $$;

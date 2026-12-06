-- Los combos armados (slug `combo-…`: Rincón Azul, Rincón Rojo) ya traen su
-- descuento en el precio. Decisión del 01/12/2026: el 10% por transferencia no
-- se les suma. La transferencia se calcula sobre el resto del carrito.
-- Misma regla que esComboArmado() / bestDiscount() en src/lib/promos.ts.
do $mig$
declare
  d text;
  antes text;
begin
  d := pg_get_functiondef('public.recalculate_order_totals'::regproc);
  antes := d;

  d := replace(d,
    E'  v_transfer_discount integer := 0;\n',
    E'  v_transfer_discount integer := 0;\n  v_transfer_base integer := 0;\n');

  d := replace(d,
    E'    v_transfer_discount := round(v_subtotal * (v_transfer_percent / 100));\n',
    E'    -- Los combos armados (slug combo-) no suman el 10%: ya vienen rebajados.\n'
    || E'    select coalesce(sum((i ->> ''price'')::integer * (i ->> ''qty'')::integer), 0)\n'
    || E'      into v_transfer_base\n'
    || E'      from jsonb_array_elements(v_items) i\n'
    || E'     where (i ->> ''slug'') not like ''combo-%'';\n'
    || E'    v_transfer_discount := round(v_transfer_base * (v_transfer_percent / 100));\n');

  if d = antes or position('v_transfer_base' in d) = 0 then
    raise exception 'No se pudo aplicar el cambio: la función no tiene el texto esperado';
  end if;

  execute d;
end
$mig$;

/*
# Tighten MUΛLIPS table privileges

1. Scope
- Keep the public catalogue readable by visitors.
- Keep customer orders and order items inaccessible to anonymous direct table access.
- Keep profiles private and prevent users from changing their own role.

2. Security changes
- Revoke inherited anonymous write and read privileges from private tables.
- Revoke direct profile updates, then grant only the display name column.
- Revoke direct order creation because orders are created by the validated create_order function.
- Preserve manager-only policies as the row-level authorization layer.

3. Important notes
- The public create_order function remains intentionally executable by visitors because checkout does not require an account; it validates all customer input and derives prices from products.
- No customer, order, or role data is readable through the anonymous table API.
*/

REVOKE ALL ON public.profiles FROM anon;
REVOKE INSERT, DELETE, UPDATE ON public.profiles FROM authenticated;
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (display_name) ON public.profiles TO authenticated;

REVOKE INSERT, UPDATE, DELETE ON public.products FROM anon;
GRANT SELECT ON public.products TO anon, authenticated;

REVOKE ALL ON public.orders FROM anon;
REVOKE INSERT, DELETE ON public.orders FROM authenticated;
GRANT SELECT, UPDATE ON public.orders TO authenticated;

REVOKE ALL ON public.order_items FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.order_items FROM authenticated;
GRANT SELECT ON public.order_items TO authenticated;

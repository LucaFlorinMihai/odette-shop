/**
 * Cake Price Service
 *
 * What the cake builder (/configurator-tort) charges:
 *  - the flavours are the cakes in the catalogue (category "torturi", sold by the kg), with
 *    their price per kg, so a cake added or repriced in /admin shows up in the builder;
 *  - the extras and delivery come from the cake_option_prices table
 *    (supabase/hackathon/03_configurator.sql).
 * Read at build time by the route loader and again in the browser, so a price edited in
 * Supabase shows up before the next build. The payment function reads the same data.
 *
 * Path: /src/services/cakePriceService.js
 */

import { supabase } from '../config/supabaseClient';
import {
  FLAVOR_CATEGORY_SLUG,
  FLAVOR_PRICE_UNIT,
  FLAVOR_PRODUCT_SELECT,
  PRICE_ROW_SELECT,
} from '../configurator/types/cake';

/**
 * @returns {Promise<{data: Array<{category: string, option_id: string, price: number}>, error: Error|null}>}
 */
export const getCakePriceRows = async () => {
  try {
    const { data, error } = await supabase.from('cake_option_prices').select(PRICE_ROW_SELECT);
    if (error) throw error;
    return { data: data || [], error: null };
  } catch (error) {
    console.error('Error fetching cake prices:', error);
    return { data: [], error };
  }
};

/**
 * The catalogue cakes the builder offers as flavours, in catalogue order.
 * @returns {Promise<{data: Array<Object>, error: Error|null}>}
 */
export const getCakeFlavorRows = async () => {
  try {
    const { data, error } = await supabase
      .from('products')
      .select(FLAVOR_PRODUCT_SELECT)
      .eq('categories.slug', FLAVOR_CATEGORY_SLUG)
      .eq('price_unit', FLAVOR_PRICE_UNIT)
      .eq('isActive', true)
      .order('order_index', { ascending: true })
      .order('name_ro', { ascending: true });
    if (error) throw error;
    return { data: data || [], error: null };
  } catch (error) {
    console.error('Error fetching cake flavours:', error);
    return { data: [], error };
  }
};

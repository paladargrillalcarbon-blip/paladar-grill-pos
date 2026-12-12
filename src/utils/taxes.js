/**
 * Impuesto al Consumo Colombia — 8% por defecto (configurable en Ajustes)
 * El impuesto ya viene INCLUIDO dentro del precio de cada producto.
 * Se desglosa a partir del precio neto con descuentos aplicados.
 * NO se aplica sobre propinas.
 */
export const IMPOCONSUMO_RATE = 0.08;

const normalizeTaxRate = (taxRate) => {
  if (taxRate === null || taxRate === undefined || taxRate === '') {
    return IMPOCONSUMO_RATE;
  }
  const parsed = Number(taxRate);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : IMPOCONSUMO_RATE;
};

/**
 * Desglosa el Impoconsumo incluido en un monto total con impuestos (ya con descuentos)
 */
export const calcImpoconsumo = (totalWithTax, taxRate = IMPOCONSUMO_RATE) => {
  const rate = normalizeTaxRate(taxRate);
  if (rate <= 0 || totalWithTax <= 0) return 0;
  const netBase = Math.round(totalWithTax / (1 + rate));
  return totalWithTax - netBase;
};

/**
 * Calcula el desglose completo de un pedido con impuesto incluido en los precios
 */
export const calcOrderTotals = (items, tip = 0, taxRate = IMPOCONSUMO_RATE) => {
  const rate = normalizeTaxRate(taxRate);
  const numericTip = Number(tip) || 0;

  const grossTotal = items.reduce((sum, item) => {
    return sum + item.price * item.quantity;
  }, 0);

  const totalDiscounts = items.reduce((sum, item) => {
    return sum + (item.discountAmount || 0) * item.quantity;
  }, 0);

  const totalWithTax = Math.max(0, grossTotal - totalDiscounts);
  const netTotal = rate > 0 ? Math.round(totalWithTax / (1 + rate)) : totalWithTax;
  const impoconsumo = totalWithTax - netTotal;
  const grandTotal = totalWithTax + numericTip;

  return {
    grossTotal,       // Venta bruta (precios con impuesto incluido)
    totalDiscounts,   // Total descuentos
    netTotal,         // Base gravable / venta neta (sin impuesto)
    impoconsumo,      // Impuesto incluido desglosado
    tip: numericTip,  // Propina (sin impoconsumo)
    grandTotal,       // Total a cobrar (productos con desc. + propina)
  };
};

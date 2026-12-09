// Informational ranges from article 6.2 of the product's terms and conditions
// (the text Core publishes; see features/terms). The operation's actual
// financing plan always comes from Core and is shown before confirmation.
export const financingGuideRanges = [
  { amount: "Hasta $50", installments: 1, days: 15 },
  { amount: "Más de $50 hasta $200", installments: 3, days: 45 },
  { amount: "Más de $200 hasta $500", installments: 4, days: 60 },
  { amount: "Más de $500 hasta $1.000", installments: 5, days: 75 },
  { amount: "Más de $1.000", installments: 6, days: 90 },
] as const;

export const paymentGuideSteps = [
  {
    title: "Disfruta 15 días sin intereses",
    description: "Paga el total de tu consumo dentro de los primeros 15 días y ahorra los intereses de financiamiento.",
    image: "/payment-guide/mascota-celebrando.png",
    imageAlt: "Nuestra mascota de Impúlsate celebrando con confeti",
  },
  {
    title: "Tu monto define tu plazo",
    description: "Si pides el equivalente a $150, tendrás 3 cuotas en 45 días, con pagos cada 15 días.",
    image: "/payment-guide/mascota-escalando.jpg",
    imageAlt: "Nuestra mascota de Impúlsate avanzando paso a paso",
  },
  {
    title: "Avanza con todo claro",
    description: "Antes de confirmar tu Pago Móvil, revisa el plan que preparamos para ti.",
    image: "/payment-guide/mascota-listo.jpg",
    imageAlt: "Nuestra mascota de Impúlsate con el pulgar arriba",
  },
] as const;

// TCP (IMOV-619): línea tipo tarjeta. Cuotas mensuales que vencen el 21, corte el 14. La comisión
// del Pago Móvil se suma a la deuda y el beneficiario recibe el monto completo. Cada cuota ya trae el
// interés y las comisiones. Cuántas cuotas y cuánto cuestan lo define la empresa: la guía no los fija.
export const tcpGuideTerms = [
  { label: "Vencimiento", value: "Día 21 de cada mes" },
  { label: "Corte", value: "Día 14 de cada mes" },
  { label: "Intereses", value: "Incluidos en cada cuota" },
  { label: "Comisiones", value: "Incluidas en cada cuota" },
] as const;

export const tcpGuideSteps = [
  {
    title: "Paga en cuotas mensuales",
    description: "Tu consumo se divide en cuotas que vencen el día 21 de cada mes.",
    image: paymentGuideSteps[0].image,
    imageAlt: paymentGuideSteps[0].imageAlt,
  },
  {
    title: "Así funciona tu plan",
    description: "Si pides el equivalente a $100, tu beneficiario recibe $100 y debes $100 más la comisión del Pago Móvil en cuotas.",
    image: paymentGuideSteps[1].image,
    imageAlt: paymentGuideSteps[1].imageAlt,
  },
  {
    title: paymentGuideSteps[2].title,
    description: paymentGuideSteps[2].description,
    image: paymentGuideSteps[2].image,
    imageAlt: paymentGuideSteps[2].imageAlt,
  },
] as const;

---
guideId: clinic.cashier.cash-drawer-shift
locale: es
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT + NEEDS_NATIVE_REVIEW
riskTier: financial
personas: [cashier, receptionist, branchManager, owner]
permission: appointments / edit
route: /front-desk/cash-drawer
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# ¿Cómo abro y cierro un turno de caja?

> Borrador de traducción automática · Requiere revisión nativa

## 1. Qué va a hacer

Abre el turno con un fondo, cuenta el cajón al cerrar e imprime el informe Z.

- **Quién lo usa:** Cajero (recepción).
- **Resultado:** Un turno cerrado con recuento correcto o con una diferencia explicada en una nota.

## 2. Por dónde empezar

- **Ruta:** Citas > Tablero de recepción > Caja
- **Atajo de apertura:** Desde **Tablero de recepción** abra **Herramientas de recepción** y luego **Caja**.  `/front-desk/cash-drawer`

## 3. Antes de empezar

- Su rol puede manejar dinero de pacientes y el plan incluye facturas.

## 4. Pasos

1. Elija la **Clínica**, escriba el **Fondo inicial** y seleccione **Abrir turno**.
2. Al final del día cuente el cajón: escriba **Efectivo contado** y **Total de comprobantes de tarjeta**.
3. Si el recuento difiere, escriba el motivo en **¿Por qué difiere el conteo? (obligatorio)** y seleccione **Cerrar turno**.
4. Imprima el informe Z: **Impresora de recibos** o **A4**.

## 5. Si su situación es distinta

- **Pendiente de aprobación:** **La diferencia supera el límite — se pidió al propietario que la revise.** La revisión la hace una persona distinta del cajero.

## 6. Qué debería ver

**La caja cuadra.** o **Diferencia pequeña registrada con su nota.**; el turno aparece en **Turnos cerrados**.

## 7. Corregir, cancelar o deshacer

- Un turno cerrado no se edita; si el recuento era erróneo, deje una nota clara y avise al revisor.

## 8. Problemas frecuentes

| Qué ve | Causa probable | Siguiente paso seguro |
|---|---|---|
| **El conteo no coincide con la caja — agregue una nota para cerrar.** | El cajón no coincide con lo esperado. | Vuelva a contar y añada una nota. |

## 9. Temas relacionados y preguntas frecuentes

- **Guías relacionadas:** clinic.cashier.collect-visit-balance, clinic.manager.reconcile-the-day
- **Última verificación:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Comentarios:** Use el control de comentarios de la guía o contacte con soporte.

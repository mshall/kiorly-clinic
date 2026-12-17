---
guideId: clinic.cashier.collect-visit-balance
locale: es
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT + NEEDS_NATIVE_REVIEW
riskTier: financial
personas: [cashier, receptionist, branchManager, owner]
permission: appointments / edit
route: /appointments/:id
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# ¿Cómo cobro el saldo de una visita?

> Borrador de traducción automática · Requiere revisión nativa

## 1. Qué va a hacer

Cobra el importe pendiente de una visita y lo registra correctamente.

- **Quién lo usa:** Cajero (recepción), responsable de sede y contable.
- **Resultado:** El saldo pendiente baja a cero o por el importe cobrado y el pago aparece en ingresos.

## 2. Por dónde empezar

- **Ruta:** Citas > Cita > Flujo de la visita
- **Atajo de apertura:** Abra la cita o su visita; la tarjeta **Visit balance due** aparece cuando hay saldo.  `/appointments/<appointmentId>`

## 3. Antes de empezar

- Su cuenta puede manejar dinero de pacientes (recepción, responsable o contable) y el plan incluye facturas.

## 4. Pasos

1. Abra la cita y localice **Flujo de la visita** y **Visit balance due**.
2. Elija el **Método de pago**; si es transferencia escriba el **ID de transacción** y suba el **Payment receipt**.
3. Seleccione **Collect balance**. Si el pago se divide entre métodos use **Split payment**.

## 5. Si su situación es distinta

- **Pendiente de aprobación:** Los reembolsos grandes tienen un umbral de aprobación y requieren un responsable o contable. Esta guía cubre solo el cobro.

## 6. Qué debería ver

Verá **Visit balance collected**.

## 7. Corregir, cancelar o deshacer

- No hay botón de deshacer para un cobro registrado; las correcciones pasan por un reembolso o ajuste aprobado por un responsable o contable (no cubierto aquí).

## 8. Problemas frecuentes

| Qué ve | Causa probable | Siguiente paso seguro |
|---|---|---|
| **Su rol no puede manejar la caja.** | Su rol no puede manejar dinero de pacientes. | Pida ayuda a un responsable. |

## 9. Temas relacionados y preguntas frecuentes

- **Guías relacionadas:** clinic.cashier.cash-drawer-shift, clinic.manager.reconcile-the-day
- **Última verificación:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Comentarios:** Use el control de comentarios de la guía o contacte con soporte.

> Nota: algunos nombres de controles se muestran en inglés en este idioma hasta que se apruebe la traducción.

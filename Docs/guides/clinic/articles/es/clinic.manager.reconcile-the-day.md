---
guideId: clinic.manager.reconcile-the-day
locale: es
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT + NEEDS_NATIVE_REVIEW
riskTier: financial
personas: [branchManager, owner, accountant, auditor]
permission: revenue / view
route: /revenue
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# ¿Cómo concilio los cobros del día?

> Borrador de traducción automática · Requiere revisión nativa

## 1. Qué va a hacer

Compara los ingresos registrados con los turnos de caja y cierra cualquier diferencia señalada.

- **Quién lo usa:** Responsable, propietario, contable y auditor.
- **Resultado:** Cada turno está **Revisado** y las cifras del día coinciden.

## 2. Por dónde empezar

- **Ruta:** Ingresos
- **Atajo de apertura:** Pulse g y luego r.  `/revenue`

## 3. Antes de empezar

- Tiene la pestaña **Ingresos** y los turnos están cerrados.

## 4. Pasos

1. Abra **Ingresos** y fije **Alcance del informe**: rango de fechas y **Alcance de clínicas**.
2. Lea **Total bruto**, **Total neto** y **Outstanding balances**.
3. Abra **Caja** y mire **Turnos cerrados**: compare **Efectivo esperado** con **Diferencia**.
4. Para cualquier turno **Requiere revisión**, escriba lo que encontró en **¿Qué encontró? (obligatorio)** y seleccione **Marcar como revisado**.

## 5. Si su situación es distinta

- **Pendiente de aprobación:** No puede revisar un turno que cerró usted; debe hacerlo otra persona.

## 6. Qué debería ver

El turno queda marcado **Revisado**.

## 7. Corregir, cancelar o deshacer

- Una revisión registrada permanece en el historial; si encuentra algo nuevo, avise al propietario o contable. No hay borrado.

## 8. Problemas frecuentes

| Qué ve | Causa probable | Siguiente paso seguro |
|---|---|---|
| «Someone other than the cashier must review the variance» (SHIFT_REVIEW_SELF) | Usted cerró ese turno. | Pida a otro aprobador. |

## 9. Temas relacionados y preguntas frecuentes

- **Guías relacionadas:** clinic.cashier.cash-drawer-shift
- **Última verificación:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Comentarios:** Use el control de comentarios de la guía o contacte con soporte.

> Nota: algunos nombres de controles se muestran en inglés en este idioma hasta que se apruebe la traducción.

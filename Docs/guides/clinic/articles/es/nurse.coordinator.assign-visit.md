---
guideId: nurse.coordinator.assign-visit
locale: es
product: kiorly-clinic (nurse edition)
edition: nurse-agency
status: MACHINE_DRAFT
riskTier: standard
personas: [homeCareCoordinator, owner]
permission: appointments / edit
route: /nurse/dispatch
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# ¿Cómo asigno una visita a domicilio a un enfermero/a?

> Borrador de traducción automática

## 1. Qué va a hacer

Elige un enfermero/a verificado y adecuado y confirma la asignación.

- **Quién lo usa:** Coordinador de atención domiciliaria y propietario de la agencia.
- **Resultado:** La visita aparece en la pantalla Hoy del enfermero/a.

## 2. Por dónde empezar

- **Ruta:** Despacho > Visitas
- **Atajo de apertura:** En el menú elija **Despacho**.  `/nurse/dispatch`

## 3. Antes de empezar

- Hay visitas próximas y personal verificado en el **Personal**.

## 4. Pasos

1. Abra **Despacho** y la pestaña **Visitas**.  
   ![nurse.coordinator.assign-visit.1](../../screenshots/nurse.coordinator.assign-visit.1.es.png)
2. Para la visita (**Sin asignar**) seleccione **Asignar**, o **Reasignar** si ya está asignada.
3. Elija el/la **Enfermero / enfermera** (primero los marcados **Sugerido**) y luego **Confirmar la asignación**.

## 5. Si su situación es distinta

- **Pendiente de aprobación:** Un enfermero/a aparece **No se puede asignar** si no está verificado o su licencia caducó; el sistema no asigna.

## 6. Qué debería ver

**Visita asignada.**

## 7. Corregir, cancelar o deshacer

- Use **Reasignar** mientras la visita no haya empezado; después: **Una visita que ya comenzó no se puede reasignar.**

## 8. Problemas frecuentes

| Qué ve | Causa probable | Siguiente paso seguro |
|---|---|---|
| **Aún no hay enfermeros / enfermeras ni auxiliares en el personal.** | No hay personal en la plantilla. | Añada primero al equipo y vuelva. |

## 9. Temas relacionados y preguntas frecuentes

- **Guías relacionadas:** nurse.setup-availability-and-zones, nurse.accept-requests-and-shifts
- **Última verificación:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Comentarios:** Use el control de comentarios de la guía o contacte con soporte.

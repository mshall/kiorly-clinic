---
guideId: nurse.complete-or-cancel-visit
locale: es
product: kiorly-clinic (nurse edition)
edition: nurse-agency
status: MACHINE_DRAFT
riskTier: standard
personas: [nurse, homeCareCoordinator, owner]
permission: appointments / edit
route: /home-visits/today
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# ¿Cómo completo o cancelo una visita?

> Borrador de traducción automática

## 1. Qué va a hacer

Cierra correctamente una visita realizada o cancela una visita o plan con un motivo registrado.

- **Quién lo usa:** El enfermero/a y el coordinador.
- **Resultado:** El estado correcto de la visita o del plan.

## 2. Por dónde empezar

- **Ruta:** Hoy
- **Atajo de apertura:** Completar: **Hoy**. Cancelar: **Visitas** o **Planes de cuidados**.  `/home-visits/today`

## 3. Antes de empezar

- El registro de visita está firmado (**Firmado …**).

## 4. Pasos

1. Para completar: desde **Hoy** seleccione **Finalizada**.
2. Para cancelar una visita: ábrala desde **Visitas**, elija **Cancelada**, escriba el motivo en **Motivo de la cancelación (visible para el paciente)** y seleccione **Guardar**.
3. Para terminar un plan de cuidados: ábralo desde **Planes de cuidados**, seleccione **Finalizar el plan**, elija el **Motivo** y escriba la **Discharge note** cuando se pida.

## 5. Si su situación es distinta

- **Pendiente de aprobación:** Si debe salir por peligro use **Abandonar la visita - situación insegura**; nunca se registra como ausencia.

## 6. Qué debería ver

El estado muestra **Finalizada** o **Cancelada**.

## 7. Corregir, cancelar o deshacer

- Un plan en pausa con **Pausar** se reanuda con **Reanudar**; terminar un plan no se puede deshacer desde la interfaz.

## 8. Problemas frecuentes

| Qué ve | Causa probable | Siguiente paso seguro |
|---|---|---|
| **No se pudo completar la acción.** | La acción no se completó (conexión o estado). | Actualice, compruebe el estado y reintente. |

## 9. Temas relacionados y preguntas frecuentes

- **Guías relacionadas:** nurse.today-route-check-in, nurse.visit-record-tasks-observations
- **Última verificación:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Comentarios:** Use el control de comentarios de la guía o contacte con soporte.

> Nota: algunos nombres de controles se muestran en inglés en este idioma hasta que se apruebe la traducción.

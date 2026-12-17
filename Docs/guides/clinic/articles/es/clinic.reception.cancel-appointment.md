---
guideId: clinic.reception.cancel-appointment
locale: es
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT
riskTier: standard
personas: [receptionist, callCenter, branchManager, owner]
permission: appointments / edit
route: /appointments/:id
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# ¿Cómo cancelo la cita de un paciente?

> Borrador de traducción automática

## 1. Qué va a hacer

Cancela una cita sin borrar su registro, con motivo si procede de Kiorly.

- **Quién lo usa:** Recepción, centro de llamadas y responsables de sede.
- **Resultado:** La cita queda como Cancelled y permanece en el historial.

## 2. Por dónde empezar

- **Ruta:** Citas > Cita
- **Atajo de apertura:** Pulse g y luego a y abra la cita.  `/appointments/<appointmentId>`

## 3. Antes de empezar

- La cita aún no está completada.

## 4. Pasos

1. Abra la cita desde **Citas**.
2. En **Estado** elija **Cancelada**.
3. Escriba el motivo en **Motivo de la cancelación (visible para el paciente)** (obligatorio si la reserva viene del marketplace de Kiorly).
4. Seleccione **Guardar**.

## 5. Si su situación es distinta

- **Solo lectura:** Sin Edit Access en **Citas** no puede cambiar el estado.
- **Pendiente de aprobación:** **Eliminar** elimina la cita y requiere Full Access. Use cancelar para conservar el historial.

## 6. Qué debería ver

El estado pasa a **Cancelada**; el motivo escrito se muestra como **Cancelada por … : …**.

## 7. Corregir, cancelar o deshacer

- Si se canceló por error, abra la cita, ponga el estado en **Programada** o **Confirmada** y guarde, si el hueco sigue libre.

## 8. Problemas frecuentes

| Qué ve | Causa probable | Siguiente paso seguro |
|---|---|---|
| **Ingrese un motivo — el paciente del marketplace de Kiorly lo verá.** | Una reserva de Kiorly exige un motivo. | Escriba un motivo y guarde. |

## 9. Temas relacionados y preguntas frecuentes

- **Guías relacionadas:** clinic.reception.reschedule-appointment, clinic.reception.no-show-and-interrupted-visit
- **Última verificación:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Comentarios:** Use el control de comentarios de la guía o contacte con soporte.

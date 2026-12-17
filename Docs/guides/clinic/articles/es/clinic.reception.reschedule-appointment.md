---
guideId: clinic.reception.reschedule-appointment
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

# ¿Cómo reprogramo la cita de un paciente?

> Borrador de traducción automática

## 1. Qué va a hacer

Mueve una cita existente a otra hora (u otro médico) sin crearla de nuevo.

- **Quién lo usa:** Recepción, centro de llamadas y responsables de sede.
- **Resultado:** La cita muestra su nueva hora con el mismo paciente y médico (salvo que los cambie).

## 2. Por dónde empezar

- **Ruta:** Citas > Cita
- **Atajo de apertura:** Pulse g y luego a y abra la cita en la lista, o desde la historia del paciente.  `/appointments/<appointmentId>`

## 3. Antes de empezar

- La cita no está **Completada** (las citas completadas no se pueden editar).
- Acordó la nueva hora con el paciente.

## 4. Pasos

1. En **Citas** busque la cita (por **MRN del paciente** o con **Buscar citas**) y ábrala.
2. En la tarjeta **Detalles** cambie **Inicio** (fecha y hora). Si hace falta, cambie **Fin** o el **Médico** si cambia el médico.  
   ![clinic.reception.reschedule.1](../../screenshots/clinic.reception.reschedule.1.es.png)
3. Deje el estado en **Programada** o **Confirmada**.
4. Seleccione **Guardar**.  
   ![clinic.reception.reschedule.2](../../screenshots/clinic.reception.reschedule.2.es.png)
5. Si aparece **Franja horaria ya reservada**, elija **Reservar a esta hora** si es intencionado, o **Cancelar** y pruebe otra hora.

## 5. Si su situación es distinta

- **Solo lectura:** **Esta cita está completada y no se puede editar.**
- **Edición:** Un paciente que reservó por Kiorly también puede cambiar la hora desde su enlace, según la política de la clínica (**Los pacientes pueden cambiar la cita hasta (horas antes)**).

## 6. Qué debería ver

Verá **Cita guardada.** y la nueva hora en la lista y el calendario.

## 7. Corregir, cancelar o deshacer

- Si puso mal la hora, abra la cita otra vez, cámbiela y seleccione **Guardar**. Para cancelar use la guía de cancelación.

## 8. Problemas frecuentes

| Qué ve | Causa probable | Siguiente paso seguro |
|---|---|---|
| **La hora de fin debe ser posterior a la hora de inicio.** | La hora de fin es anterior al inicio. | Corrija **Fin** o bórrelo. |
| **La fecha y hora de inicio son obligatorias.** | Se borró la fecha u hora de inicio. | Escriba la fecha y la hora. |

## 9. Temas relacionados y preguntas frecuentes

- **Guías relacionadas:** clinic.reception.book-appointment, clinic.reception.cancel-appointment
- **¿Cambia según el rol?** Necesita la pestaña **Citas** con Edit Access; los campos de tarifa siguen la visibilidad financiera.
- **Última verificación:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Comentarios:** Use el control de comentarios de la guía o contacte con soporte.

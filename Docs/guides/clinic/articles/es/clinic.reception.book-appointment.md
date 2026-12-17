---
guideId: clinic.reception.book-appointment
locale: es
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT
riskTier: standard
personas: [receptionist, callCenter, branchManager, owner]
permission: appointments / edit
route: /appointments
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# ¿Cómo reservo una cita para un paciente?

> Borrador de traducción automática

## 1. Qué va a hacer

Reserva una visita para un paciente con un médico a una hora concreta.

- **Quién lo usa:** Recepción, centro de llamadas y responsables de sede.
- **Resultado:** La cita aparece en la lista como Scheduled.

## 2. Por dónde empezar

- **Ruta:** Citas > Reservar una cita
- **Atajo de apertura:** Pulse g y luego a.  `/appointments`

## 3. Antes de empezar

- El paciente está registrado (o tiene nombre y teléfono para una primera visita).
- Conoce al médico y la clínica, y el horario está configurado.

## 4. Pasos

1. Abra **Citas** y seleccione **Reservar una cita**.  
   ![clinic.reception.book-appointment.1](../../screenshots/clinic.reception.book-appointment.1.es.png)
2. En el paso **Personas y clínica** elija la **Clínica**, luego **Paciente existente**: busque por nombre o MRN y elija la fila. Para una primera visita elija **Paciente nuevo (primera consulta)** y escriba nombre y teléfono.  
   ![clinic.reception.book-appointment.2](../../screenshots/clinic.reception.book-appointment.2.es.png)
3. Elija el **Médico** (**Seleccionar médico…**) y seleccione **Continuar**.
4. En el paso **Horario y tipo** fije **Inicio** (fecha y hora) y elija **Tipo de consulta**. Deje **Fin** rellenado salvo que la duración sea distinta y seleccione **Continuar**.
5. En el paso **Tarifa y confirmación** revise **Resumen de la reserva** (y **Scheduled fee ( … )** si se muestra para su rol) y seleccione **Crear**.
6. Si aparece la ventana **Franja horaria ya reservada**, seleccione **Reservar a esta hora** solo si reservar a la misma hora es intencionado; si no, seleccione **Cancelar** y cambie la hora.

## 5. Si su situación es distinta

- **Solo lectura:** Con View Access no puede reservar; pida Edit Access a un administrador.
- **Edición:** Reserva de primera visita solo con nombre y teléfono: **Reserve solo con el nombre y el teléfono. Termine el perfil del paciente antes de registrar la llegada, iniciar un encuentro o marcar la consulta como completada. Las inasistencias nunca requieren una historia completa. Los números de teléfono son únicos — si este teléfono ya está registrado, verá al paciente existente.**

## 6. Qué debería ver

Verá **Cita creada.** y la reserva en **Próximas y recientes**.

## 7. Corregir, cancelar o deshacer

- Para cambiar la hora, use la guía de reprogramación. Para cancelar, use la guía de cancelación.

## 8. Problemas frecuentes

| Qué ve | Causa probable | Siguiente paso seguro |
|---|---|---|
| **Esta cita es posterior a la hora de cierre de la clínica ( … ). Aún puede reservarla, pero confirme que es intencional.** | La hora es posterior al cierre. | Cambie la hora o confirme que es intencionado. |
| **No se encontraron médicos.** | No hay médico activo en la clínica elegida. | Cambie de clínica o pida a la dirección activar al médico. |

## 9. Temas relacionados y preguntas frecuentes

- **Guías relacionadas:** clinic.reception.reschedule-appointment, clinic.reception.cancel-appointment, clinic.reception.check-in-patient
- **Última verificación:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Comentarios:** Use el control de comentarios de la guía o contacte con soporte.

> Nota: algunos nombres de controles se muestran en inglés en este idioma hasta que se apruebe la traducción.

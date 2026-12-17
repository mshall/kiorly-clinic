---
guideId: clinic.reception.no-show-and-interrupted-visit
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

# ¿Qué hago si un paciente no llega o se va a mitad de la visita?

> Borrador de traducción automática

## 1. Qué va a hacer

Conoce las acciones que el producto ofrece realmente: reprogramar, cancelar o deshacer la llegada.

- **Quién lo usa:** Recepción y responsables de sede.
- **Resultado:** La cita y la cola reflejan lo que ocurrió realmente.

## 2. Por dónde empezar

- **Ruta:** Citas > Cita
- **Atajo de apertura:** Abra la cita desde **Citas** o **Tablero de recepción**.  `/appointments/<appointmentId>`

## 3. Antes de empezar

- La cita aún no está **Completada**.

## 4. Pasos

1. El paciente tiene la llegada registrada pero no responde: en **Tablero de recepción** seleccione **Omitir** (se muestra **Omitido (no presente)**).
2. El paciente no llegó y quiere otra hora: siga la guía de reprogramación.
3. El paciente no vendrá: abra la cita, elija **Cancelada** y guarde con un motivo claro.
4. El paciente se fue antes de la exploración: abra la cita y seleccione **Deshacer el registro de llegada**. Aviso: borra el ticket y la visita en borrador vinculada; no lo use si el médico ya empezó a documentar.
5. El paciente se fue tras empezar la exploración: deje la visita en **Borrador** y avise al médico; solo él la finaliza (**Finalizar encuentro**).

## 5. Si su situación es distinta

- **Pendiente de aprobación:** El producto no tiene un botón manual para registrar una ausencia; ese estado lo asigna el sistema. No improvise otra vía.

## 6. Qué debería ver

El nuevo estado (**Cancelada**) o la hora aparece en la lista.

## 7. Corregir, cancelar o deshacer

- Cada paso se revierte en la misma pantalla: cambie el estado de nuevo o registre la llegada otra vez.

## 8. Problemas frecuentes

| Qué ve | Causa probable | Siguiente paso seguro |
|---|---|---|
| **Finalice primero la consulta** | La visita sigue abierta. | Pida al médico que la finalice primero. |

## 9. Temas relacionados y preguntas frecuentes

- **Guías relacionadas:** clinic.reception.manage-queue, clinic.reception.reschedule-appointment, clinic.reception.cancel-appointment
- **Última verificación:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Comentarios:** Use el control de comentarios de la guía o contacte con soporte.

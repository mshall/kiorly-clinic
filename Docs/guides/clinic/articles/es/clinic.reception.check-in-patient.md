---
guideId: clinic.reception.check-in-patient
locale: es
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT + NEEDS_NATIVE_REVIEW
riskTier: financial
personas: [receptionist, cashier, branchManager, owner]
permission: appointments / edit
route: /appointments/:id
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# ¿Cómo registro la llegada de un paciente?

> Borrador de traducción automática · Requiere revisión nativa

## 1. Qué va a hacer

Registra la llegada del paciente, cobra si procede e imprime el ticket de cola.

- **Quién lo usa:** Recepción, cajero y responsables de sede.
- **Resultado:** El paciente está en la cola con un número de ticket y una visita en borrador lista para el médico.

## 2. Por dónde empezar

- **Ruta:** Citas > Cita > Registro rápido de llegada
- **Atajo de apertura:** Abra la cita de hoy desde **Citas** (g y luego a) o **Tablero de recepción** (g y luego b).  `/appointments/<appointmentId>`

## 3. Antes de empezar

- La historia está completa; si ve **Incompleto — terminar antes de registrar la llegada**, complete primero el perfil (**Completar el perfil del paciente**).
- Para cobrar, su cuenta debe poder ver los campos de tarifa.

## 4. Pasos

1. Abra la cita. Verá la tarjeta **Registro rápido de llegada**.  
   ![clinic.reception.check-in.1](../../screenshots/clinic.reception.check-in.1.es.png)
2. Si el paciente paga ahora, escriba el importe en **Payment today** y elija el **Método de pago**: **Efectivo**, **InstaPay** o **Fawry**.
3. Para InstaPay o Fawry escriba el **ID de transacción** del recibo de la transferencia.
4. Elija una **Sala de examen preferida** o deje **Asignar automáticamente al iniciar la visita**.
5. Seleccione **Registrar la llegada e imprimir el turno** (o Ctrl+Intro).  
   ![clinic.reception.check-in.2](../../screenshots/clinic.reception.check-in.2.es.png)

## 5. Si su situación es distinta

- **Solo lectura:** Con View Access en **Citas** la tarjeta no permite registrar la llegada.
- **Pendiente de aprobación:** **Payment channel fee — collect with transaction ID and receipt before completing the visit.**

## 6. Qué debería ver

Verá el número de **Turno** y el botón **Abrir atención**.

## 7. Corregir, cancelar o deshacer

- Si registró la llegada por error: **Deshacer el registro de llegada**. **Devuelve la cita al estado Confirmada y elimina el turno de la cola y el borrador de la atención, para que pueda reiniciar el flujo de la visita.** (Aviso: se borra la visita en borrador; úselo antes de que el médico empiece a escribir.)

## 8. Problemas frecuentes

| Qué ve | Causa probable | Siguiente paso seguro |
|---|---|---|
| **Upload the transfer payment receipt (PDF or image) to mark this fee as collected.** | El canal es una transferencia y no hay recibo adjunto. | Suba el **Payment receipt**. |

## 9. Temas relacionados y preguntas frecuentes

- **Guías relacionadas:** clinic.reception.manage-queue, clinic.cashier.collect-visit-balance
- **Última verificación:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Comentarios:** Use el control de comentarios de la guía o contacte con soporte.

> Nota: algunos nombres de controles se muestran en inglés en este idioma hasta que se apruebe la traducción.

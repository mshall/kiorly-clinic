---
guideId: clinic.reception.manage-queue
locale: es
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT
riskTier: standard
personas: [receptionist, callCenter, branchManager, owner]
permission: appointments / edit
route: /front-desk/board
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# ¿Cómo gestiono la cola de espera?

> Borrador de traducción automática

## 1. Qué va a hacer

Llama a los pacientes en orden, inicia las visitas y vigila las salas.

- **Quién lo usa:** Recepción y responsables.
- **Resultado:** Los pacientes pasan de la espera a la sala y las salas se liberan al finalizar la visita.

## 2. Por dónde empezar

- **Ruta:** Citas > Tablero de recepción
- **Atajo de apertura:** Pulse g y luego b.  `/front-desk/board`

## 3. Antes de empezar

- Los pacientes tienen la llegada registrada (vea la guía de llegada).

## 4. Pasos

1. Abra **Tablero de recepción**. Verá **En espera**, **En las salas de examen** y **Salas**.  
   ![clinic.reception.manage-queue.1](../../screenshots/clinic.reception.manage-queue.1.es.png)
2. Para el paciente al que le toca, seleccione **Llamar**.
3. Cuando el paciente esté listo seleccione **Iniciar visita**; se asigna una sala automáticamente.
4. Si nadie responde a la llamada, seleccione **Omitir** (se muestra **Omitido (no presente)**).
5. **Abrir atención** abre la visita para el médico.

## 5. Si su situación es distinta

- **Solo lectura:** Sin Edit Access puede ver el tablero pero no actuar.

## 6. Qué debería ver

**Visita iniciada — sala de examen asignada.** y el paciente pasa a **En las salas de examen**.

## 7. Corregir, cancelar o deshacer

- Ticket omitido por error: vaya a la cita, use **Deshacer el registro de llegada** y registre la llegada de nuevo (se borra la visita en borrador: hágalo antes de que el médico escriba).

## 8. Problemas frecuentes

| Qué ve | Causa probable | Siguiente paso seguro |
|---|---|---|
| **No hay pacientes en la cola de espera.** | Nadie tiene la llegada registrada todavía. | Registre la llegada desde la cita. |

## 9. Temas relacionados y preguntas frecuentes

- **Guías relacionadas:** clinic.reception.check-in-patient, clinic.reception.no-show-and-interrupted-visit
- **Última verificación:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Comentarios:** Use el control de comentarios de la guía o contacte con soporte.

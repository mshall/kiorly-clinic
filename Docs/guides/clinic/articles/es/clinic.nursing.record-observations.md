---
guideId: clinic.nursing.record-observations
locale: es
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT + NEEDS_NATIVE_REVIEW
riskTier: clinical
personas: [nurse, physician, branchManager]
permission: encounters / edit
route: /encounters/:id
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# ¿Cómo registro las constantes de un paciente y paso el relevo al médico?

> Borrador de traducción automática · Requiere revisión nativa

## 1. Qué va a hacer

Registra tensión, pulso, temperatura y más en la visita del paciente para que el médico los encuentre listos.

- **Quién lo usa:** Enfermería del centro y el médico.
- **Resultado:** Las constantes quedan guardadas en la visita abierta y visibles para el médico.

## 2. Por dónde empezar

- **Ruta:** Atenciones
- **Atajo de apertura:** Pulse g y luego e, o use **Abrir atención** desde el tablero de recepción.  `/encounters/<encounterId>`

## 3. Antes de empezar

- El paciente tiene la llegada registrada y la visita está **Borrador**.

## 4. Pasos

1. Abra la visita desde **Atenciones**.  
   ![clinic.nursing.record-observations.1](../../screenshots/clinic.nursing.record-observations.1.es.png)
2. En la tarjeta **Vitals** escriba **Presión sistólica**, **Presión diastólica**, **Frecuencia cardíaca (lpm)**, **SpO₂ (%)** y **Temp. (°C)**, y **Peso (kg)** y **Talla (cm)** si hace falta.
3. Seleccione **Save vitals**.
4. Si un valor le preocupa, avise al médico en persona de inmediato; el sistema no da consejos de tratamiento.

## 5. Si su situación es distinta

- **Solo lectura:** **Finalizado — solo lectura.**
- **Pendiente de aprobación:** El relevo al médico aquí consiste en guardar en la misma visita. El centro no tiene pantalla de relevo de turno; el relevo domiciliario tiene su propia guía.

## 6. Qué debería ver

Los valores permanecen en la tarjeta **Vitals** al reabrir la visita.

## 7. Corregir, cancelar o deshacer

- Para corregir un valor mientras la visita está **Borrador**: cambie el número y seleccione **Save vitals** de nuevo. Tras la firma hace falta una enmienda documentada del médico.

## 8. Problemas frecuentes

| Qué ve | Causa probable | Siguiente paso seguro |
|---|---|---|
| **Finalizado — solo lectura.** | La visita ya se firmó. | Pida una enmienda documentada al médico. |

## 9. Temas relacionados y preguntas frecuentes

- **Guías relacionadas:** clinic.clinician.write-encounter-notes, nurse.coordinator.shift-handover
- **Última verificación:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Comentarios:** Use el control de comentarios de la guía o contacte con soporte.

> Nota: algunos nombres de controles se muestran en inglés en este idioma hasta que se apruebe la traducción.

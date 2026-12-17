---
guideId: clinic.clinician.write-encounter-notes
locale: es
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT + NEEDS_NATIVE_REVIEW
riskTier: clinical
personas: [physician, branchManager]
permission: encounters / edit
route: /encounters/:id
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# ¿Cómo abro una visita y escribo las notas clínicas?

> Borrador de traducción automática · Requiere revisión nativa

## 1. Qué va a hacer

Escribe el motivo, hallazgos, evaluación y plan en el formulario SOAP y guarda.

- **Quién lo usa:** El médico responsable.
- **Resultado:** Las notas quedan guardadas como borrador listas para firmar.

## 2. Por dónde empezar

- **Ruta:** Atenciones
- **Atajo de apertura:** Pulse g y luego e y abra la visita del paciente.  `/encounters/<encounterId>`

## 3. Antes de empezar

- El paciente tiene la llegada registrada y la visita está asignada a usted.

## 4. Pasos

1. Abra la visita desde **Atenciones**. Elija el **Tipo de consulta**.
2. En **SOAP** escriba **Motivo de consulta**, **Subjetivo**, **Objetivo**, **Evaluación** y **Plan**.
3. Seleccione **Guardar**. La visita sigue **Borrador** (**Borrador — puede guardar los cambios.**).

## 5. Si su situación es distinta

- **Sin conexión:** Sin conexión la página sigue abierta pero guardar falla; no la cierre y use **Intentar de nuevo** cuando vuelva la conexión.
- **Solo lectura:** **Finalizado — solo lectura.**

## 6. Qué debería ver

Verá **Encuentro guardado. Estado: … .**

## 7. Corregir, cancelar o deshacer

- Edite y guarde mientras la visita esté **Borrador**. Tras la firma vea la guía de firmar y corregir.

## 8. Problemas frecuentes

| Qué ve | Causa probable | Siguiente paso seguro |
|---|---|---|
| **Encuentro no encontrado.** | La visita no está asignada a usted o se eliminó. | Vuelva a la lista (**Volver a la lista**) y consulte con recepción. |

## 9. Temas relacionados y preguntas frecuentes

- **Guías relacionadas:** clinic.clinician.request-lab-or-imaging, clinic.clinician.prescribe-and-follow-up, clinic.clinician.sign-and-correct
- **Última verificación:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Comentarios:** Use el control de comentarios de la guía o contacte con soporte.

---
guideId: nurse.visit-record-tasks-observations
locale: es
product: kiorly-clinic (nurse edition)
edition: nurse-solo
status: MACHINE_DRAFT + NEEDS_NATIVE_REVIEW
riskTier: clinical
personas: [nurse]
permission: appointments / edit
route: /nurse/visits/:appointmentId
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# ¿Cómo registro tareas y observaciones en el registro de visita?

> Borrador de traducción automática · Requiere revisión nativa

## 1. Qué va a hacer

Registra tareas hechas, constantes y notas y firma el registro.

- **Quién lo usa:** El enfermero/a que realizó la visita.
- **Resultado:** Un registro de visita firmado y bloqueado, con actualización a la familia si hay consentimiento.

## 2. Por dónde empezar

- **Ruta:** Hoy > Registro de la visita
- **Atajo de apertura:** Desde **Hoy** seleccione **Registro de la visita** en la visita.  `/nurse/visits/<appointmentId>`

## 3. Antes de empezar

- Ha registrado **Llegué**.

## 4. Pasos

1. En **Tareas realizadas** añada una tarea con **Nueva tarea** y **Agregar**, y marque las terminadas.
2. En **Vitals** seleccione **Record vitals** y escriba los valores. (**Normal ranges are a placeholder until the medical officer signs them off.**)
3. Escriba las **Notas de enfermería**. Para un medicamento administrado: **The structured medication record is not open yet. Write medicine, dose, route and time.**
4. Seleccione **Guardar** y luego **Firmar y bloquear**. Un valor crítico requiere registrar antes la acción.
5. Si hay consentimiento, use **Enviar mensaje a la familia (WhatsApp)**.

## 5. Si su situación es distinta

- **Solo lectura:** **El personal de enfermería nunca receta. El registro está bloqueado; finalice la visita desde la pantalla Hoy.**

## 6. Qué debería ver

**Registro de la visita guardado.** y luego **Registro de la visita firmado y bloqueado.**

## 7. Corregir, cancelar o deshacer

- Antes de firmar edite y guarde. Tras firmar el registro se bloquea; corrija mediante el panel de enmiendas si lo tiene, o avise a su responsable.

## 8. Problemas frecuentes

| Qué ve | Causa probable | Siguiente paso seguro |
|---|---|---|
| **Un valor crítico no tiene ninguna acción registrada. Regístrela arriba antes de firmar.** | Un valor crítico no tiene acción registrada. | Registre la acción en **Valor crítico** y luego firme. |

## 9. Temas relacionados y preguntas frecuentes

- **Guías relacionadas:** nurse.escalate-and-safety-contact, nurse.complete-or-cancel-visit
- **Última verificación:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Comentarios:** Use el control de comentarios de la guía o contacte con soporte.

> Nota: algunos nombres de controles se muestran en inglés en este idioma hasta que se apruebe la traducción.

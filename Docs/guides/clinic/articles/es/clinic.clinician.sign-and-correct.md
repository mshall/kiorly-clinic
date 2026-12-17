---
guideId: clinic.clinician.sign-and-correct
locale: es
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT + NEEDS_NATIVE_REVIEW
riskTier: clinical
personas: [physician]
permission: encounters / edit
route: /encounters/:id
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# ¿Cómo firmo una visita y la corrijo después?

> Borrador de traducción automática · Requiere revisión nativa

## 1. Qué va a hacer

Cierra la visita con su firma y, si encuentra un error, lo corrige con una enmienda documentada.

- **Quién lo usa:** El médico responsable y los supervisores de grupo para enmiendas.
- **Resultado:** Una visita **Finalizado** con un historial de enmiendas claro.

## 2. Por dónde empezar

- **Ruta:** Atenciones > Encuentro
- **Atajo de apertura:** Abra la visita desde **Atenciones**.  `/encounters/<encounterId>`

## 3. Antes de empezar

- Es el médico responsable y su verificación profesional está completa.

## 4. Pasos

1. Revise las notas y medicamentos y seleccione **Finalizar encuentro**.
2. En la ventana **¿Finalizar este encuentro?** lea el mensaje y seleccione **Sí, finalizar**.
3. Tras firmar, la nota sigue editable un breve plazo (**Se puede editar hasta el … ; después la nota se bloquea.**) y luego se bloquea (**Bloqueado el … — los cambios requieren una enmienda documentada.**).
4. Para corregir una nota bloqueada abra **Enmendar una nota firmada**, escriba el motivo y seleccione **Reabrir para enmendar**, haga el cambio y luego **Firmar la nota enmendada**.

## 5. Si su situación es distinta

- **Pendiente de aprobación:** Si se emitió una receta: **This visit has an issued prescription (version … ). Amending supersedes it: its QR code and PDF link stop verifying at once. After you sign again, version … is issued with a new QR code.**

## 6. Qué debería ver

Verá **Encuentro finalizado. Estado: … .**; tras una enmienda, **Historial de enmiendas** la lista.

## 7. Corregir, cancelar o deshacer

- No hay una anulación de firma silenciosa; la única vía admitida es la enmienda documentada y la firma original y su motivo quedan en el historial.

## 8. Problemas frecuentes

| Qué ve | Causa probable | Siguiente paso seguro |
|---|---|---|
| **You cannot sign or issue a prescription until your professional verification is approved. Complete verification in your profile.** | La verificación profesional no está completa. | Complete la verificación desde **Perfil**. |

## 9. Temas relacionados y preguntas frecuentes

- **Guías relacionadas:** clinic.clinician.write-encounter-notes
- **Última verificación:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Comentarios:** Use el control de comentarios de la guía o contacte con soporte.

> Nota: algunos nombres de controles se muestran en inglés en este idioma hasta que se apruebe la traducción.

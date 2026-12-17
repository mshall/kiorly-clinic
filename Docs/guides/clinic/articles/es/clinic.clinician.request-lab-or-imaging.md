---
guideId: clinic.clinician.request-lab-or-imaging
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

# ¿Cómo solicito análisis o imágenes para un paciente?

> Borrador de traducción automática · Requiere revisión nativa

## 1. Qué va a hacer

Añade una orden de laboratorio o imagen a la visita y envía el análisis a un laboratorio.

- **Quién lo usa:** El médico responsable.
- **Resultado:** La orden aparece en la visita con su estado hasta que lleguen los resultados.

## 2. Por dónde empezar

- **Ruta:** Atenciones > Órdenes de laboratorio e imagen
- **Atajo de apertura:** Abra la visita y baje a **Órdenes de laboratorio e imagen**, o use **Lab orders** en la barra lateral.  `/encounters/<encounterId>`

## 3. Antes de empezar

- Es un clínico verificado y el médico responsable.

## 4. Pasos

1. En **Órdenes de laboratorio e imagen** elija el **Tipo de orden**: **Laboratorio** o **Imagen**.
2. Escriba el nombre de la prueba o estudio y seleccione **Agregar orden**.
3. Para una orden electrónica formal abra **New electronic lab order**: busque con **Search the test catalogue**, fije **Priority** y **Collection**, y luego **Issue to laboratory** (o **Save as draft**).
4. Si aparece **This patient already has an open order for:**, revise antes de seleccionar **Issue anyway**.

## 5. Si su situación es distinta

- **Pendiente de aprobación:** **These tests need extra authorisation and cannot be ordered electronically:**

## 6. Qué debería ver

**Order issued (version … )** o **Orden creada**.

## 7. Corregir, cancelar o deshacer

- Para cancelar una orden emitida abra sus detalles desde **Lab orders** y use las acciones disponibles. Las órdenes emitidas llevan versión y nunca se alteran en silencio.

## 8. Problemas frecuentes

| Qué ve | Causa probable | Siguiente paso seguro |
|---|---|---|
| **Add at least one test.** | No se añadió ninguna prueba. | Añada al menos una prueba. |

## 9. Temas relacionados y preguntas frecuentes

- **Guías relacionadas:** clinic.clinician.write-encounter-notes
- **Última verificación:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Comentarios:** Use el control de comentarios de la guía o contacte con soporte.

> Nota: algunos nombres de controles se muestran en inglés en este idioma hasta que se apruebe la traducción.

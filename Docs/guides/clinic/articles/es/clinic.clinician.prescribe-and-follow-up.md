---
guideId: clinic.clinician.prescribe-and-follow-up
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

# ¿Cómo escribo una receta y fijo un seguimiento?

> Borrador de traducción automática · Requiere revisión nativa

## 1. Qué va a hacer

Añade medicamentos a la visita, genera la receta y registra el seguimiento.

- **Quién lo usa:** El médico responsable (no enfermería).
- **Resultado:** Una receta generada y guardada y un seguimiento registrado.

## 2. Por dónde empezar

- **Ruta:** Atenciones > Medications
- **Atajo de apertura:** Abra la visita y baje a la tarjeta **Medications**.  `/encounters/<encounterId>`

## 3. Antes de empezar

- Su verificación profesional está aprobada (si no: **You cannot sign or issue a prescription until your professional verification is approved. Complete verification in your profile.**).

## 4. Pasos

1. En **Medications** seleccione **Agregar medicamento** y escriba **Medicamento**, **Dosage**, **Frecuencia** y **Quantity**.
2. Si aparece una alerta de seguridad grave debe escribir el **Safety override reason** tras revisarla usted mismo.
3. Seleccione **Generate prescription**. Imprima con **Print prescription** si hace falta.
4. Para el seguimiento escriba **Volver en (semanas)** y **Nota de seguimiento** y seleccione **Guardar**. Se muestra **Seguimiento pendiente**. La reserva de la visita de seguimiento se hace en **Citas**.

## 5. Si su situación es distinta

- **Pendiente de aprobación:** **You cannot sign or issue a prescription until your professional verification is approved. Complete verification in your profile.**

## 6. Qué debería ver

**Prescription generated and saved.**

## 7. Corregir, cancelar o deshacer

- Para quitar un medicamento antes de firmar use **Quitar** (solo borrador). Con **¿Marcar que no se prescribieron medicamentos?** lea la advertencia: elimina los medicamentos añadidos y las recetas subidas.

## 8. Problemas frecuentes

| Qué ve | Causa probable | Siguiente paso seguro |
|---|---|---|
| **Quantity must be a whole number from 1 to 100000.** | La cantidad no es un número entero. | Corrija la cantidad. |

## 9. Temas relacionados y preguntas frecuentes

- **Guías relacionadas:** clinic.clinician.sign-and-correct, clinic.reception.book-appointment
- **Última verificación:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Comentarios:** Use el control de comentarios de la guía o contacte con soporte.

> Nota: algunos nombres de controles se muestran en inglés en este idioma hasta que se apruebe la traducción.

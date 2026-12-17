---
guideId: clinic.manager.merge-duplicate-patients
locale: es
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT + NEEDS_NATIVE_REVIEW
riskTier: consent
personas: [branchManager, owner]
permission: patients / full
route: /patients/duplicates
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# ¿Cómo fusiono dos historias del mismo paciente?

> Borrador de traducción automática · Requiere revisión nativa

## 1. Qué va a hacer

Fusiona historias con el mismo teléfono en una y mueve visitas y documentos.

- **Quién lo usa:** Solo responsables de sede, administradores de clínica y de grupo.
- **Resultado:** Una sola historia con todas las visitas.

## 2. Por dónde empezar

- **Ruta:** Pacientes > Pacientes duplicados
- **Atajo de apertura:** Desde **Pacientes** seleccione **Pacientes duplicados**.  `/patients/duplicates`

## 3. Antes de empezar

- Es administrador de clínica, sede o grupo.

## 4. Pasos

1. Abra **Pacientes duplicados** y revise cada grupo.  
   ![clinic.reception.handle-duplicate.2](../../screenshots/clinic.reception.handle-duplicate.2.es.png)
2. Lea las etiquetas: **Combinación segura** o **Revisar nombres**.
3. En cada grupo elija la historia que conserva (**Conservar · combinar …**), revise la ventana **¿Combinar estas historias?** y seleccione **Combinar historias**.
4. Solo para grupos seguros puede usar **Combinar todos los grupos seguros**.

## 5. Si su situación es distinta

- **Solo lectura:** Quienes no son responsables no pueden usar esta página.

## 6. Qué debería ver

**Duplicado combinado en esta historia.**

## 7. Corregir, cancelar o deshacer

- La interfaz no tiene botón para deshacer la fusión. Compruebe bien los nombres antes de fusionar; si duda, deje el grupo.

## 8. Problemas frecuentes

| Qué ve | Causa probable | Siguiente paso seguro |
|---|---|---|
| **No se encontraron duplicados de número de teléfono.** | Ninguna historia comparte teléfono. | No hay nada que hacer. |

## 9. Temas relacionados y preguntas frecuentes

- **Guías relacionadas:** clinic.reception.handle-possible-duplicate
- **Última verificación:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Comentarios:** Use el control de comentarios de la guía o contacte con soporte.

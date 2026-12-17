---
guideId: clinic.reception.handle-possible-duplicate
locale: es
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT + NEEDS_NATIVE_REVIEW
riskTier: consent
personas: [receptionist, callCenter, branchManager, owner]
permission: patients / edit
route: /patients
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# ¿Cómo gestiono un posible paciente duplicado?

> Borrador de traducción automática · Requiere revisión nativa

## 1. Qué va a hacer

Confirma si el paciente ya está registrado o registra correctamente a una persona realmente distinta.

- **Quién lo usa:** Recepción y centro de llamadas. Fusionar dos historias es solo para responsables.
- **Resultado:** Una sola historia para el paciente, o dos marcadas para revisión.

## 2. Por dónde empezar

- **Ruta:** Pacientes > Registrar paciente > Contacto y clínica
- **Atajo de apertura:** Aparece sola mientras escribe un teléfono o documento durante el registro.  `/patients`

## 3. Antes de empezar

- Ha empezado a registrar un paciente y escrito el teléfono.

## 4. Pasos

1. Lea el panel **Possible existing patients**: nombre, MRN, año de nacimiento y similitud. Es una pista que usted confirma, nunca una fusión automática.  
   ![clinic.reception.register-patient.3](../../screenshots/clinic.reception.register-patient.3.es.png)
2. Confirme con el paciente. Si es la misma persona, seleccione **Use this patient** y continúe con la historia existente.
3. Si aparece la ventana **Número de teléfono ya registrado**, seleccione **Ver paciente** para abrir la historia existente, o **Cambiar número de teléfono** si el número estaba mal escrito.  
   ![clinic.reception.handle-duplicate.1](../../screenshots/clinic.reception.handle-duplicate.1.es.png)
4. Si es realmente otra persona (por ejemplo un familiar que comparte el número), seleccione **This is a different person** o **Yes, a different person (shared phone)**. Se crea una historia separada y el par queda marcado para revisión.
5. Si no está seguro, no termine el registro; pida a un responsable de sede que lo revise.

## 5. Si su situación es distinta

- **Pendiente de aprobación:** Fusionar dos historias lo hace solo un responsable desde **Pacientes duplicados** (vea la guía del responsable).

## 6. Qué debería ver

Tras **Saved as a different person on a shared phone.** o abrir la historia existente, continúa con la historia correcta.

## 7. Corregir, cancelar o deshacer

- Si eligió mal antes de guardar, seleccione **Atrás** y cambie la elección. Tras guardar, pida a un responsable que revise y fusione.

## 8. Problemas frecuentes

| Qué ve | Causa probable | Siguiente paso seguro |
|---|---|---|
| **Un paciente de esta organización ya usa este número de teléfono. No puede crear otro paciente con el mismo teléfono. Use la historia existente o ingrese un número distinto.** | El mismo teléfono ya lo usa un paciente de la organización. | Abra la historia existente o cambie el número. |
| **Incompleto — terminar antes de registrar la llegada** en la historia existente | La historia se reservó solo con nombre y teléfono. | Complete el perfil antes del registro de llegada. |

## 9. Temas relacionados y preguntas frecuentes

- **Guías relacionadas:** clinic.reception.find-or-register-patient, clinic.manager.merge-duplicate-patients
- **Última verificación:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Comentarios:** Use el control de comentarios de la guía o contacte con soporte.

> Nota: algunos nombres de controles se muestran en inglés en este idioma hasta que se apruebe la traducción.

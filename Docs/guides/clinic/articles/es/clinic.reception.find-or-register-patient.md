---
guideId: clinic.reception.find-or-register-patient
locale: es
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT
riskTier: standard
personas: [receptionist, callCenter, branchManager, owner]
permission: patients / edit
route: /patients
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# ¿Cómo busco a un paciente o registro uno nuevo con seguridad?

> Borrador de traducción automática

## 1. Qué va a hacer

Encuentra la historia existente del paciente o registra uno nuevo sin crear duplicados.

- **Quién lo usa:** Recepción, centro de llamadas y responsables de sede.
- **Resultado:** El paciente tiene una sola historia, lista para reservar.

## 2. Por dónde empezar

- **Ruta:** Pacientes
- **Atajo de apertura:** Pulse g y luego p (en menos de dos segundos), o use **Buscar paciente** arriba (⌘K).  `/patients`

## 3. Antes de empezar

- Ha iniciado sesión con la pestaña **Pacientes** disponible.
- Tiene el nombre del paciente en inglés y en árabe y su número móvil.

## 4. Pasos

1. Abra **Pacientes** en la barra lateral.
2. Escriba el nombre, teléfono, documento de identidad o MRN en **Búsqueda rápida** (pista: **Nombre, identificador del paciente, MRN, teléfono, documento de identidad…**).  
   ![clinic.reception.register-patient.1](../../screenshots/clinic.reception.register-patient.1.es.png)
3. Si el paciente aparece, abra su historia y úsela. No lo registre de nuevo.
4. Si ve **Ningún paciente coincide con su búsqueda.**, seleccione **Registrar paciente**.
5. En el paso **Identidad** escriba **Nombre (inglés)**, **Apellido (inglés)**, **Nombre (árabe)** y **Apellido (árabe)**, elija **Masculino** o **Femenino** y seleccione **Continuar**.  
   ![clinic.reception.register-patient.2](../../screenshots/clinic.reception.register-patient.2.es.png)
6. En el paso **Contacto y clínica** escriba el **Teléfono**. Espere a que termine la comprobación **Possible existing patients**.  
   ![clinic.reception.register-patient.3](../../screenshots/clinic.reception.register-patient.3.es.png)
7. Si aparece un paciente similar, deténgase y siga la guía de duplicados. Si no aparece ninguno, seleccione **Continuar**.
8. En el paso **Contexto y confirmación** responda **¿Cómo nos encontraron?** (obligatorio) y seleccione **Crear paciente**.

## 5. Si su situación es distinta

- **Solo lectura:** Si su pestaña **Pacientes** es View Access, puede buscar y abrir historias, pero no registrar ni editar.
- **Sin conexión:** Si está sin conexión: **Guardado en este dispositivo. Se registrará cuando vuelva la conexión.**

## 6. Qué debería ver

Verá **Paciente registrado.** y el paciente aparece en la lista con un MRN.

## 7. Corregir, cancelar o deshacer

- Para corregir datos, abra la fila y seleccione **Editar paciente**.
- **Eliminar paciente** no está disponible para recepción; pida ayuda a un responsable.

## 8. Problemas frecuentes

| Qué ve | Causa probable | Siguiente paso seguro |
|---|---|---|
| **El teléfono es obligatorio.** | El campo de teléfono está vacío. | Escriba el número y continúe. |
| **No se pudo cargar la lista de pacientes. Revise su conexión e inténtelo de nuevo.** | Conexión débil o servicio no disponible. | Seleccione **Intentar de nuevo**. |

## 9. Temas relacionados y preguntas frecuentes

- **Guías relacionadas:** clinic.reception.handle-possible-duplicate, clinic.reception.book-appointment
- **¿Puedo registrar sin fecha de nacimiento?** Sí, la fecha de nacimiento es opcional en el paso 1.
- **Última verificación:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Comentarios:** Use el control de comentarios de la guía o contacte con soporte.

> Nota: algunos nombres de controles se muestran en inglés en este idioma hasta que se apruebe la traducción.

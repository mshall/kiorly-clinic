---
guideId: nurse.connectivity-loss-and-sync
locale: es
product: kiorly-clinic (nurse edition)
edition: nurse-solo
status: MACHINE_DRAFT
riskTier: standard
personas: [nurse, receptionist, homeCareCoordinator]
permission: patients / edit
route: /offline/today
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# ¿Qué pasa si pierdo la conexión y cómo gestiono un conflicto de sincronización?

> Borrador de traducción automática

## 1. Qué va a hacer

Sabe qué funciona sin conexión y cómo sincronizar los registros guardados en el dispositivo.

- **Quién lo usa:** Enfermería y recepción.
- **Resultado:** Hoy se ve en solo lectura y los registros guardados se sincronizan al volver la conexión.

## 2. Por dónde empezar

- **Ruta:** Hoy (sin conexión)
- **Atajo de apertura:** Aparece sola al perder la conexión (**Sin conexión**).  `/offline/today`

## 3. Antes de empezar

- Abrió Hoy al menos una vez con conexión.

## 4. Pasos

1. Sin conexión verá **Está sin conexión — se muestra la última agenda guardada en caché (solo lectura).** bajo el título **Hoy (sin conexión)**.
2. El registro de un paciente se guarda en el dispositivo: **Guardado en este dispositivo. Se registrará cuando vuelva la conexión.** (**En espera de sincronizar**).
3. Al volver la conexión se sincroniza sola (**Sincronizando…**), o seleccione **Sincronizar ahora** en **Registros sin conexión**.
4. Si un registro muestra **No se pudo sincronizar** por un conflicto (**Los datos entran en conflicto con un paciente existente.**), busque al paciente existente y continúe en su historia en vez de repetir.

## 5. Si su situación es distinta

- **Solo lectura:** **Solo lectura sin conexión. Los cambios se sincronizan al reconectarse.**
- **Sin conexión:** Los documentos adjuntos no se guardan sin conexión: **Guardado en este dispositivo. Los documentos adjuntos no se conservan sin conexión: agréguelos al paciente después de la sincronización.**

## 6. Qué debería ver

**… registros sin conexión sincronizados.**

## 7. Corregir, cancelar o deshacer

- Un borrador aún en el dispositivo puede descartarse desde la lista si su rol lo permite; tras sincronizar, corríjalo desde la historia.

## 8. Problemas frecuentes

| Qué ve | Causa probable | Siguiente paso seguro |
|---|---|---|
| **Los borradores sin conexión no están disponibles para su rol.** | Su rol no puede guardar borradores sin conexión. | Espere a que vuelva la conexión. |

## 9. Temas relacionados y preguntas frecuentes

- **Guías relacionadas:** clinic.reception.find-or-register-patient
- **Última verificación:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Comentarios:** Use el control de comentarios de la guía o contacte con soporte.

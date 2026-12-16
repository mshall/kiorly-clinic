import type { IntegrationFailureResolution } from "./integration-failure-hints";

type Locale = "en" | "ar" | "fr" | "es";

const AR: Partial<Record<string, IntegrationFailureResolution>> = {
  auth: {
    summary: "فشل مصادقة التكامل.",
    likelyCause: "رمز Bearer غير صالح أو تم تدويره، أو العميل معطّل.",
    actions: [
      "أعد إنشاء رمز Bearer من إدارة → عملاء واجهة التكامل.",
      "تأكد من صيغة Authorization: Bearer kio_live.<clientKey>.<secret>.",
      "رموز JWT للموظفين مرفوضة على مسارات /integrations/*.",
    ],
    severity: "critical",
  },
  forbidden: {
    summary: "العميل لا يملك صلاحية لهذا الإجراء.",
    actions: [
      "أضف نطاقات APPOINTMENTS_* أو OPERATIONS_* على عميل التكامل.",
      "إذا كنت تستخدم قيود العيادات، أضف معرف العيادة إلى القائمة المسموحة.",
    ],
    severity: "warning",
  },
  webhook: {
    summary: "فشل تسليم الويب هوك الصادر.",
    actions: [
      "تحقق من أن عنوان الويب هوك يمكن الوصول إليه من خادم الـ API.",
      "تحقق من توقيع X-Kiorly-Signature باستخدام سر التوقيع.",
    ],
    severity: "warning",
  },
  notFound: {
    summary: "المورد المشار إليه غير موجود.",
    actions: ["تأكد من معرفات العيادة والطبيب والمريض ضمن المؤسسة."],
    severity: "warning",
  },
  validation: {
    summary: "فشل التحقق من الطلب.",
    actions: ["قارن الحقول مع وثائق OpenAPI لمسارات /integrations."],
    severity: "info",
  },
  default: {
    summary: "فشل طلب التكامل الخارجي.",
    actions: [
      "تأكد أن عميل التكامل نشط وأن النطاقات تشمل هذه الواجهة.",
      "تحقق من قائمة العيادات المسموحة على العميل.",
    ],
    severity: "warning",
  },
};

/** W2-CL-API: French (vous) and Spanish (usted), MACHINE_DRAFT for developer-facing integration hints (UI/error tier, not critical). Identifiers, header names and scope names stay as written. */
const FR: Partial<Record<string, IntegrationFailureResolution>> = {
  auth: {
    summary: "L’authentification de l’intégration a échoué.",
    likelyCause: "Le jeton Bearer est invalide ou a été renouvelé, ou le client est désactivé.",
    actions: [
      "Générez à nouveau le jeton Bearer depuis Administration → Clients d’intégration.",
      "Vérifiez le format Authorization: Bearer kio_live.<clientKey>.<secret>.",
      "Les jetons JWT du personnel sont refusés sur les routes /integrations/*.",
    ],
    severity: "critical",
  },
  forbidden: {
    summary: "Le client n’est pas autorisé à effectuer cette action.",
    actions: [
      "Ajoutez les périmètres APPOINTMENTS_* ou OPERATIONS_* au client d’intégration.",
      "Si vous limitez l’accès par établissement, ajoutez l’identifiant de l’établissement à la liste autorisée.",
    ],
    severity: "warning",
  },
  webhook: {
    summary: "La remise du webhook sortant a échoué.",
    actions: [
      "Vérifiez que l’adresse du webhook est joignable depuis le serveur de l’API.",
      "Vérifiez la signature X-Kiorly-Signature avec le secret de signature.",
    ],
    severity: "warning",
  },
  notFound: {
    summary: "La ressource demandée est introuvable.",
    actions: ["Vérifiez les identifiants de l’établissement, du praticien et du patient dans l’organisation."],
    severity: "warning",
  },
  validation: {
    summary: "La validation de la demande a échoué.",
    actions: ["Comparez les champs avec la documentation OpenAPI des routes /integrations."],
    severity: "info",
  },
  default: {
    summary: "La demande d’intégration externe a échoué.",
    actions: [
      "Vérifiez que le client d’intégration est actif et que ses périmètres couvrent cette API.",
      "Vérifiez la liste des établissements autorisés pour ce client.",
    ],
    severity: "warning",
  },
};

const ES: Partial<Record<string, IntegrationFailureResolution>> = {
  auth: {
    summary: "Falló la autenticación de la integración.",
    likelyCause: "El token Bearer no es válido o fue renovado, o el cliente está desactivado.",
    actions: [
      "Genere de nuevo el token Bearer desde Administración → Clientes de integración.",
      "Compruebe el formato Authorization: Bearer kio_live.<clientKey>.<secret>.",
      "Los tokens JWT del personal se rechazan en las rutas /integrations/*.",
    ],
    severity: "critical",
  },
  forbidden: {
    summary: "El cliente no tiene permiso para esta acción.",
    actions: [
      "Agregue los ámbitos APPOINTMENTS_* u OPERATIONS_* al cliente de integración.",
      "Si limita el acceso por centro, agregue el identificador del centro a la lista permitida.",
    ],
    severity: "warning",
  },
  webhook: {
    summary: "Falló la entrega del webhook saliente.",
    actions: [
      "Compruebe que la dirección del webhook sea accesible desde el servidor de la API.",
      "Compruebe la firma X-Kiorly-Signature con el secreto de firma.",
    ],
    severity: "warning",
  },
  notFound: {
    summary: "No se encontró el recurso indicado.",
    actions: ["Compruebe los identificadores del centro, del profesional y del paciente dentro de la organización."],
    severity: "warning",
  },
  validation: {
    summary: "Falló la validación de la solicitud.",
    actions: ["Compare los campos con la documentación OpenAPI de las rutas /integrations."],
    severity: "info",
  },
  default: {
    summary: "Falló la solicitud de integración externa.",
    actions: [
      "Compruebe que el cliente de integración esté activo y que sus ámbitos incluyan esta API.",
      "Compruebe la lista de centros permitidos del cliente.",
    ],
    severity: "warning",
  },
};

export function localizeIntegrationFailureResolution(
  locale: string | undefined,
  key: "auth" | "forbidden" | "webhook" | "notFound" | "validation" | "default",
  fallback: IntegrationFailureResolution,
): IntegrationFailureResolution {
  const l = locale?.toLowerCase() ?? "";
  const loc: Locale = l.startsWith("ar") ? "ar" : l.startsWith("fr") ? "fr" : l.startsWith("es") ? "es" : "en";
  if (loc === "en") return fallback;
  const translated = { ar: AR, fr: FR, es: ES }[loc][key];
  if (!translated) return fallback;
  return {
    summary: translated.summary ?? fallback.summary,
    likelyCause: translated.likelyCause ?? fallback.likelyCause,
    actions: translated.actions?.length ? translated.actions : fallback.actions,
    severity: translated.severity ?? fallback.severity,
  };
}

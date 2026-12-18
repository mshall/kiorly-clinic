// Renders HANDOVER_AR_EG.md (Egyptian Arabic skeleton) from live data. No hand-typed results: every number comes from MANIFEST rows, deploy-table.json,
// release-state.json and the rehearsal evidence. A chapter with no evidence says so explicitly (لسه مفيش دليل) instead of inventing content.
const NONE = 'لسه مفيش دليل (UNVERIFIED): المالك لسه ما سجّلش صفوف مدموجة أو متحقق منها.';
const ladderAr = { implemented: 'اتبنى (implemented)', merged: 'اتدمج (merged)', aws_test_deployed: 'اتنشر على AWS TEST', native_built: 'نسخة موبايل اتبنت (native built)', device_verified: 'اتجرّب على جهاز حقيقي', pilot_eligible: 'جاهز للتجربة الميدانية (pilot)', publicly_released: 'اتنشر للعامة' };
const stAr = { NOT_REACHED: 'لسه ما وصلناش', REACHED_PARTIAL: 'وصلنا جزئيا', REACHED: 'وصلنا' };
const rowsOf = (rows, secs) => rows.filter((r) => secs.includes(r.section) && r.reported_by);
const list = (rows, secs) => { const x = rowsOf(rows, secs); return x.length ? x.map((r) => `- ${r.id} **${r.status}** (${r.owner}): ${r.evidence ?? 'بدون دليل'}${r.note ? ` - ${r.note}` : ''}`).join('\n') : `- ${NONE}`; };

export function handover({ manifest, rows, dtRows, rs, rehearsal, now, product, hosted }) {
  const c = manifest.status_counts; const tot = manifest.total_rows;
  const t = rehearsal?.tests ?? [];
  const stepCount = t.reduce((a, x) => a + x.steps.length, 0); const failed = t.flatMap((x) => x.steps.filter((s) => s.status === 'FAIL').map((s) => `${s.id}`));
  const assertions = rehearsal?.totals?.assertions ?? 0; const notRun = t.flatMap((x) => x.steps.flatMap((s) => (s.notRun ?? []).map((n) => `${s.id}: ${n.what}`)));
  const gates = rehearsal?.gates ?? [];
  let s = `# تسليم V3 (Kiorly One Patient App 03) بالعربي المصري: هيكل مولَّد ${now.slice(0, 10)}، محتاج مراجعة من متحدث أصلي (REVIEW_PENDING)

كل اللي هنا تجريبي (synthetic) وعلى AWS TEST بس. مفيش إنتاج، ولا عيادة حقيقية (ولا د. أحمد)، ولا مريض حقيقي، ولا رفع على المتاجر، ولا موافقة تجارية.

**الحالة النهائية: ${rs.final_status} (غير مُصدَر).** الصلاحية الحالية ما بتسمحش بنشر للعامة، وأي رقم هنا مش معناه إن المنتج جاهز تجاريا.

## 1. سلّم الحالة (كل درجة منفصلة)
| الدرجة | الوضع | الأساس |
|---|---|---|
${Object.entries(manifest.ladder).map(([k, v]) => `| ${ladderAr[k]} | ${stAr[v] ?? v} | ${k === 'publicly_released' ? 'ممنوع تحت التفويض ده' : manifest.ladder_basis[k]} |`).join('\n')}

القاعدة: نشر AWS لوحده عمره ما يثبت إن تطبيق الموبايل اتحدّث. وجود الكود المدموج مش دليل إنه اتجرّب على جهاز.

## 2. أرقام الصفوف (من MANIFEST.json)
- ${tot} صف في ${Object.keys(manifest.per_section).length} قسم (القسم 02 هو النتيجة المطلوبة للمنتج). الحالات: ${Object.entries(c).map(([k, v]) => `${k} ${v}`).join('، ')}.
- مجموعات: ${Object.entries(manifest.per_group).sort().map(([g, v]) => `${g} (${v.rows} صف، ${v.done} مدموج أو أعلى)`).join('، ')}.
- تحذيرات التجميع: ${manifest.aggregation_warnings.length}.

## 3. أدلة V2 (السابق)
- V2 اتسلّم: marketplace على TEST بـ build id \`64b75178d9ea247161f5e5911432f1555f112307\`، وClinic على \`bd41b76c9995b86f19cdd7750450f65d3d3e8756\`، ومرجع التسليم \`_docs/kiorly-passport-scale/v2/HANDOVER_AR_EG.md\` (Clinic a1a7cbbb).
- البند P18-V2-R007 (Shadow Mode) لسه BLOCKED على بوابة MFA عند المؤسس، وده بيأثر على أي ادعاء بتفعيل Marketplace لمستخدمين فعليين.

## 4. قرار الدمج (ADR، القسم 03، المالك g1)
${list(rows, ['03'])}

## 5. المعمارية قبل وبعد والأداء المقاس (القسم 04، g1)
${list(rows, ['04'])}

## 6. مصفوفة التوافق (T12، من تمرين الإصدار)
${rehearsal?.t12 ? `| رقم البناء | الخدمة الأساسية | Discover مؤهل | السجل الطبي |\n|---|---|---|---|\n${rehearsal.t12.table.map((r) => `| ${r.build} | ${r.core ? 'شغالة' : 'مكسورة'} | ${r.discoverEligible ? 'أيوه' : 'لأ'} | ${r.history ? 'محفوظ' : 'ناقص'} |`).join('\n')}\n\nأدنى بناء متوافق مع Discover حسب الإعداد التجريبي: **${rehearsal.t12.minDiscover}**. تخزين التطبيق المشفّر (schema 2 إلى 3) في اتجاه واحد: الرجوع لنسخة أقدم بيطلب تسجيل دخول تاني ومزامنة من السيرفر، والبيانات على السيرفر ما بتتأثرش.\n\nده نموذج مرجعي (MODEL) مش نسخ موبايل حقيقية.` : NONE}

## 7. كتالوج المسارات (القسم 09، g4)
${rehearsal?.routes ? `المسارات المسجّلة في نموذج التمرين: ${Object.entries(rehearsal.routes).map(([k, v]) => `\`${k}\` ← ${v}`).join('، ')}.\n\nالمالك g4:` : 'المالك g4:'}
${list(rows, ['09'])}

## 8. جدول الإتاحة (rollout truth table، من T06)
${rehearsal?.t06 ? `${rehearsal.t06.combinations} تركيبة (منطقة × خدمة × مدعو × بناء × منصة): الواجهة والرابط والسيرفر متفقين في ${rehearsal.t06.combinations - rehearsal.t06.disagreements}، ومختلفين في ${rehearsal.t06.disagreements}.\n\n| الشخص | الخدمة | مدعو | الإتاحة | حجز جديد |\n|---|---|---|---|---|\n${rehearsal.t06.summary.map((r) => `| ${r.person} | ${r.vertical} | ${r.invited ? 'أيوه' : 'لأ'} | ${r.exposure} | ${r.server ? 'مسموح' : 'ممنوع'} |`).join('\n')}\n\n(بناء حديث على iOS فقط؛ الجدول الكامل في \`tools/passport-qualify/v3/evidence/rehearsal.json\`.) الجدول الرسمي للقرار مسؤولية g3 (القسم 07):` : NONE}
${list(rows, ['07', '08'])}

## 9. الشاشات الرئيسية والتجربة (الأقسام 05 و06، g2)
${list(rows, ['05', '06'])}

## 10. مسودات المتجر واللغات واللقطات (القسم 10، g5)
مسودات فقط، ولا رفع ولا تعديل لأي صفحة عامة. ترجمات الفرنسي والإسباني آلية وحالتها REVIEW_PENDING. اللقطات لازم تكون حقيقية ومعقّمة وبتوضّح نوع الجهاز (جهاز حقيقي، emulator، simulator، متصفح)؛ ممنوع لقطات مفبركة.
${list(rows, ['10'])}

## 11. تعريفات لوحة التبني والخصوصية (القسم 11، g5)
${list(rows, ['11'])}

## 12. تمرين الإصدار T01-T12 (القسم 12)
${rehearsal ? `نتيجة النموذج المرجعي: ${t.length} اختبار، ${stepCount} خطوة، ${assertions} تأكيد على قنوات (شاشة، API، حالة مخزّنة، أحداث، صلاحيات، عدم وجود كتابة غير مقصودة). خطوات فاشلة: ${failed.length ? failed.join('، ') : 'مفيش'}.\n\n| الاختبار | العنوان | النموذج | المنتج (صفوف المالكين) | نسخة موبايل | جهاز | مستضاف |\n|---|---|---|---|---|---|---|\n${t.map((x) => `| ${x.id} | ${x.title} | ${x.layers.MODEL} | ${x.layers.PRODUCT} | ${x.layers.NATIVE_BUILD} | ${x.layers.DEVICE} | ${x.layers.HOSTED} |`).join('\n')}\n\nالمعنى: طبقة النموذج بتنفّذ التأكيدات فعلا؛ باقي الطبقات UNVERIFIED لحد ما يتوفر بناء موقّع وجهاز وتشغيل مستضاف (القسم 13).` : NONE}

### الأجزاء اللي ما اتنفّذتش (skipped، بسبب)
${notRun.length ? notRun.slice(0, 40).map((x) => `- ${x}`).join('\n') : '- مفيش'}

## 13. بوابات الإصدار (القسم 13)
${gates.length ? `| البوابة | الشرط | النتيجة | عدد التأكيدات |\n|---|---|---|---|\n${gates.map((g) => `| ${g.id} | ${g.name} | ${g.status} | ${g.assertions} |`).join('\n')}\n\nأي FAIL هنا يوقف قبول الإصدار لحد التصحيح وإعادة الاختبار. نجاح النموذج ما يلغيش ضرورة الاختبار على المنتج الحقيقي.` : NONE}

## 14. الـ PRs وCI وأرقام التشغيل
${dtRows.length ? dtRows.map((r) => `- ${r.group} ${r.repo} ${r.pr} (أقسام ${r.sections ?? '-'}) ${r.label} ${r.merge_sha ?? ''} ${r.workflow_run ?? ''} ${r.build_id ?? ''}`).join('\n') : '- لسه مفيش PR مدموجة لـ V3 مسجّلة في deploy-table.json.'}
تفاصيل كل صف في \`DEPLOY_TABLE.md\`. ${product ? `نتيجة الـ specs المدموجة (marketplace \`${product.marketplace_sha.slice(0, 8)}\`، على Postgres محلي خاص وبيانات تجريبية، مستوى FIXTURE_TESTED مش مستضاف): unit ${product.unit.passed}/${product.unit.tests} في ${product.unit.suites} ملف، integration ${product.integration.passed}/${product.integration.tests} في ${product.integration.suites} ملف.` : 'لسه ماتشغّلتش specs المنتج المدموج (UNVERIFIED).'}

## 15. الأدلة المستضافة والبناءات
- نسخ موبايل اتبنت: ${rs.native_builds.length || 'ولا واحدة'} (محتاجة توقيع تجريبي معتمد وجهاز؛ الحالة BLOCKED لحد ما يتوفروا).
- تشغيل على أجهزة: ${rs.device_verified.length || 'ولا واحد'}.
- ملفات ربط النطاقات (apple-app-site-association / assetlinks.json): ${hosted ? (hosted.rows.find((r) => r.id === 'V3H06.association-files')?.note ?? 'UNVERIFIED') : 'UNVERIFIED'}. الحالة BLOCKED لحد ما المؤسس يدّي Apple Team ID وبصمات SHA-256 الخاصة بتوقيع Android لتطبيق \`com.kiorly.app\`.

### فحوصات AWS TEST المستضافة (من غير تسجيل دخول، قراءة بس، V3H01..V3H07)
${hosted ? `| الفحص | النتيجة | الملاحظة |\n|---|---|---|\n${hosted.rows.map((r) => `| ${r.id} | ${r.status} | ${r.note.replace(/\|/g, '/')} |`).join('\n')}\n\nالتشغيل: ${hosted.at}. الفحوصات دي بتثبت إن البناء والصحة والمصادقة وحالة الأمان الافتراضية سليمين (VERIFIED_TEST للصفوف PASS بس). **مش** بتثبت رحلات المريض بعد تسجيل الدخول ولا سلوك الروابط والتنقل بعد تشغيل الفلاجات، لأن مفيش دخول تجريبي مسموح وكل الفلاجات المقفولة OFF.` : 'لسه ماتشغّلتش (UNVERIFIED).'}

## 16. Runbook الرجوع (rollback)
1. إعدادات التحكم: انشر إعداد جديد بنسخة أعلى فيه القيم الآمنة (ما بنرجّعش رقم النسخة لورا). الإعداد الآمن: Passport والرعاية المباشرة شغالين، Discover كارت أو قايمة انتظار في مصر بس، وباقي الدول مخفي.
2. kill switch: بيوقف الحجز الجديد فورا ويحافظ على المواعيد المؤكدة والمدفوعات والاستردادات.
3. نشر الـ API/الويب: عن طريق workflow \`Deploy to AWS\` أو \`Deploy to kx-test\` بالنسخة السابقة، وتأكد من build-id ونقطة الصحة (health ready).
4. الموبايل: ما بنستخدمش مسار متجر. الرجوع لنسخة أقدم بيحتاج إعادة تسجيل دخول وإعادة مزامنة (التخزين المحلي في اتجاه واحد).
5. بعد أي رجوع: أعد T03 وT07 وT12 وتأكد من السجلات المؤكدة.

## 17. قرارات المالك المطلوبة
- بوابات الفلاجات المقفولة (MFA) وقرار ظهور Discover ومدى التفعيل: عند المؤسس فقط.
- أي قرار نهائي بخصوص هوية المتجر أو إيقاف تطبيق قديم (غير قابل للرجوع): موافقة المؤسس.
- مراجعة الترجمة العربية والفرنسية والإسبانية.

## 17ب. قضايا ونواقص مفتوحة (من release-state.json)
${(rs.open_items ?? []).length ? rs.open_items.map((x) => `- **${x.id}** (${x.label}، المالك: ${x.owner}): ${x.ar}`).join('\n') : '- مفيش'}

## 17ج. محتاج بوابة المؤسس (مش هنقلبها إحنا)
${(rs.founder_gate ?? []).length ? rs.founder_gate.map((x) => `- ${x}`).join('\n') : '- مفيش'}

## 18. أمر الاستئناف الوحيد
\`\`\`
${rs.resume_command}
\`\`\`
`;
  return s;
}

// ========================================================
// 1. إعدادات الاتصال بـ Supabase وحالة الجلسة والصلاحيات
// ========================================================
const SUPABASE_URL = 'https://supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1qYXFibmdlaHZ4bXZsZHFqYXd1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc2ODMxNDYsImV4cCI6MjExMzI1OTE0Nn0.jURW6EFaStXxs5F8gUtNAs6-XA_NuSWmllTrSshhQ4M';
const STUDENTS_TABLE = 'students';
const TEACHERS_TABLE = 'teachers';
const SUBJECTS_TABLE = 'subjects';

let supabaseClient = null;
let allStudents = JSON.parse(localStorage.getItem('school_students_cache') || '[]');
let allTeachers = JSON.parse(localStorage.getItem('school_teachers_cache') || '[]');
let allSubjects = JSON.parse(localStorage.getItem('school_subjects_cache') || '[]');

let schoolStages = JSON.parse(localStorage.getItem('school_stages') || '["الأول متوسط","الثاني متوسط","الثالث متوسط","الرابع","الخامس","السادس"]');
let schoolSections = JSON.parse(localStorage.getItem('school_sections') || '["أ","ب","ج","د"]');
let allHolidays = JSON.parse(localStorage.getItem('school_holidays') || '[]');
let masterWeeklySchedule = JSON.parse(localStorage.getItem('school_weekly_schedule') || '{}');
let subjectRubrics = JSON.parse(localStorage.getItem('subject_rubrics') || '{}');

let gradeGovernance = JSON.parse(localStorage.getItem('grade_governance') || '{}');
let supervisorVisits = JSON.parse(localStorage.getItem('supervisor_visits') || '[]');
let staffAttendanceLog = JSON.parse(localStorage.getItem('staff_attendance_log') || '{}');

let authCredentials = JSON.parse(localStorage.getItem('auth_credentials') || JSON.stringify({
  adminUser: 'admin',
  adminPass: 'admin123',
  principalUser: 'manager',
  principalPass: '1234',
  supervisorUser: 'supervisor',
  supervisorPass: '5555'
}));

let rolePermissions = JSON.parse(localStorage.getItem('role_permissions') || JSON.stringify({
  principal: ['students-tab', 'teachers-tab', 'sections-tab', 'subjects-tab', 'teacher-field-tab', 'principal-tab', 'supervisor-tab', 'results-tab'],
  supervisor: ['teachers-tab', 'supervisor-tab', 'results-tab'],
  teacher: ['subjects-tab', 'teacher-field-tab']
}));

let portalBranding = JSON.parse(localStorage.getItem('portal_branding') || JSON.stringify({
  adTitle: 'لوحة الإعلانات والتبليغات المدرسية',
  adText: 'أهلاً بكم في البوابة الإلكترونية الرسمية للمدرسة. نرجو من طلبتنا الأعزاء الالتزام بالدوام الرسمي والمثابرة، كما نرحب بمتابعة أولياء الأمور الكرام لمستوى أبنائهم العلمي.',
  img1: 'https://unsplash.com',
  img2: 'https://unsplash.com',
  img3: 'https://unsplash.com'
}));

let currentSession = { role: 'admin', userId: 'admin', displayName: '🛡️ الآدمن / الإدارة', subjectFilter: null };
let currentActiveTab = 'students-tab';
let currentLayoutMode = 'split';
let selectedAuditStage = null;
let selectedAuditSection = null;
let currentLightboxIndex = 0;

const DEFAULT_RUBRIC = [
  { key: 'c1', label: 'نشاط صفي', max: 40 },
  { key: 'ext', label: 'نشاط لاصفي', max: 30 },
  { key: 'beh', label: 'سلوك ومواظبة', max: 30 }
];

const AVATAR_BOY = "data:image/svg+xml;charset=utf-8," + encodeURIComponent("<svg xmlns='http://w3.org' viewBox='0 0 100 100'><rect width='100' height='100' fill='#dbeafe'/><circle cx='50' cy='38' r='18' fill='#2563eb'/><path d='M20 88 C20 65, 80 65, 80 88' fill='#2563eb'/></svg>");
const AVATAR_GIRL = "data:image/svg+xml;charset=utf-8," + encodeURIComponent("<svg xmlns='http://w3.org' viewBox='0 0 100 100'><rect width='100' height='100' fill='#fce7f3'/><circle cx='50' cy='38' r='18' fill='#db2777'/><path d='M20 88 C20 65, 80 65, 80 88' fill='#db2777'/></svg>");

// ========================================================
// 2. دوال مساعدة (الأرقام، الحسابات العراقية، الصور، الحفظ المزدوج)
// ========================================================
function toEnDigits(str) {
  if (str === null || str === undefined) return '';
  return String(str).replace(/[٠-٩]/g, function(d) {
    return '٠١٢٣٤٥٦٧٨٩'.indexOf(d);
  }).replace(/[۰-۹]/g, function(d) {
    return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d);
  });
}

function saveToLocalFallback() {
  try {
    localStorage.setItem('school_students_cache', JSON.stringify(allStudents));
    localStorage.setItem('school_teachers_cache', JSON.stringify(allTeachers));
    localStorage.setItem('school_subjects_cache', JSON.stringify(allSubjects));
  } catch (e) {
    console.warn('تعذر الحفظ في localStorage بسبب حجم الصور الكبير:', e);
  }
}

function getRubricForSubject(subjectName) {
  return subjectRubrics[subjectName] || DEFAULT_RUBRIC;
}

function customizeSubjectRubric() {
  const sub = getActiveSubjectForTeacherField();
  const current = getRubricForSubject(sub);
  const c1 = prompt('اسم الفقرة الأولى (الافتراضي: ' + current[0].label + '):', current[0].label) || current[0].label;
  const m1 = parseInt(toEnDigits(prompt('الدرجة القصوى لـ (' + c1 + '):', current[0].max))) || current[0].max;
  const c2 = prompt('اسم الفقرة الثانية (الافتراضي: ' + current[1].label + '):', current[1].label) || current[1].label;
  const m2 = parseInt(toEnDigits(prompt('الدرجة القصوى لـ (' + c2 + '):', current[1].max))) || current[1].max;
  const c3 = prompt('اسم الفقرة الثالثة (الافتراضي: ' + current[2].label + '):', current[2].label) || current[2].label;
  const m3 = parseInt(toEnDigits(prompt('الدرجة القصوى لـ (' + c3 + '):', current[2].max))) || current[2].max;

  subjectRubrics[sub] = [
    { key: 'c1', label: c1, max: m1 },
    { key: 'ext', label: c2, max: m2 },
    { key: 'beh', label: c3, max: m3 }
  ];
  localStorage.setItem('subject_rubrics', JSON.stringify(subjectRubrics));
  renderTeacherField();
}

function computeIraqiSubjectRecord(rec) {
  rec = rec || {};
  const n = function(v) { return (v !== '' && v !== undefined && v !== null && !isNaN(Number(v))) ? Number(v) : null; };

  const m1_act_sum = (n(rec.m1_c1) || 0) + (n(rec.m1_ext) || 0) + (n(rec.m1_beh) || 0);
  const m1_has = n(rec.m1_c1) !== null || n(rec.m1_ext) !== null || n(rec.m1_beh) !== null || n(rec.m1_writ) !== null;
  const m1_final = m1_has ? Math.round((m1_act_sum + (n(rec.m1_writ) || 0)) / 2) : '';

  const m2_act_sum = (n(rec.m2_c1) || 0) + (n(rec.m2_ext) || 0) + (n(rec.m2_beh) || 0);
  const m2_has = n(rec.m2_c1) !== null || n(rec.m2_ext) !== null || n(rec.m2_beh) !== null || n(rec.m2_writ) !== null;
  const m2_final = m2_has ? Math.round((m2_act_sum + (n(rec.m2_writ) || 0)) / 2) : '';

  const term1_avg = (m1_final !== '' && m2_final !== '') ? Math.round((m1_final + m2_final) / 2) : (m1_final !== '' ? m1_final : (m2_final !== '' ? m2_final : ''));

  const t2_m1_act_sum = (n(rec.t2_m1_c1) || 0) + (n(rec.t2_m1_ext) || 0) + (n(rec.t2_m1_beh) || 0);
  const t2_m1_has = n(rec.t2_m1_c1) !== null || n(rec.t2_m1_ext) !== null || n(rec.t2_m1_beh) !== null || n(rec.t2_m1_writ) !== null;
  const t2_m1_final = t2_m1_has ? Math.round((t2_m1_act_sum + (n(rec.t2_m1_writ) || 0)) / 2) : '';

  const t2_m2_act_sum = (n(rec.t2_m2_c1) || 0) + (n(rec.t2_m2_ext) || 0) + (n(rec.t2_m2_beh) || 0);
  const t2_m2_has = n(rec.t2_m2_c1) !== null || n(rec.t2_m2_ext) !== null || n(rec.t2_m2_beh) !== null || n(rec.t2_m2_writ) !== null;
  const t2_m2_final = t2_m2_has ? Math.round((t2_m2_act_sum + (n(rec.t2_m2_writ) || 0)) / 2) : '';

  const term2_avg = (t2_m1_final !== '' && t2_m2_final !== '') ? Math.round((t2_m1_final + t2_m2_final) / 2) : (t2_m1_final !== '' ? t2_m1_final : (t2_m2_final !== '' ? t2_m2_final : ''));

  const mid = n(rec.midyear);
  const saeeParts = [term1_avg, mid, term2_avg].filter(function(x) { return x !== '' && x !== null; });
  const saee = saeeParts.length > 0 ? Math.round(saeeParts.reduce(function(a, b) { return a + b; }, 0) / saeeParts.length) : '';

  const finEx = n(rec.final_exam);
  const total_sum = (saee !== '' && finEx !== null) ? (saee + finEx) : '';
  const final_grade = total_sum !== '' ? Math.round(total_sum / 2) : (saee !== '' ? saee : '');

  const needs_ikmal = (final_grade !== '' && final_grade < 50);
  const ikmalEx = n(rec.ikmal_exam);
  const after_ikmal = (needs_ikmal && saee !== '' && ikmalEx !== null) ? Math.round((saee + ikmalEx) / 2) : '';
  const effective_grade = (after_ikmal !== '') ? after_ikmal : (final_grade !== '' ? final_grade : 0);

  return {
    m1_act_sum: m1_has ? m1_act_sum : '',
    m1_final: m1_final,
    m2_act_sum: m2_has ? m2_act_sum : '',
    m2_final: m2_final,
    term1_avg: term1_avg,
    midyear: mid !== null ? mid : '',
    t2_m1_act_sum: t2_m1_has ? t2_m1_act_sum : '',
    t2_m1_final: t2_m1_final,
    t2_m2_act_sum: t2_m2_has ? t2_m2_act_sum : '',
    t2_m2_final: t2_m2_final,
    term2_avg: term2_avg,
    saee: saee,
    final_exam: finEx !== null ? finEx : '',
    total_sum: total_sum,
    final_grade: final_grade,
    needs_ikmal: needs_ikmal,
    ikmal_exam: ikmalEx !== null ? ikmalEx : '',
    after_ikmal: after_ikmal,
    effective_grade: effective_grade
  };
}

function getStudentOverallResult(st) {
  const gradesObj = st.grades || {};
  const entries = Object.entries(gradesObj).filter(function(item) { return item[1] !== '' && item[1] !== null && !isNaN(Number(item[1])); });
  if (entries.length === 0) {
    return { total: 0, avg: 0, statusText: 'قيد الدراسة', badgeColor: '#64748b' };
  }
  let total = 0;
  let failed = [];
  entries.forEach(function(item) {
    const val = Number(toEnDigits(item[1]));
    total += val;
    if (val < 50) failed.push(item[0]);
  });
  const avg = Math.round((total / entries.length) * 10) / 10;
  if (failed.length === 0) return { total: total, avg: avg, statusText: 'ناجح', badgeColor: '#16a34a' };
  if (failed.length <= 2) return { total: total, avg: avg, statusText: 'مكمل (' + failed.join('، ') + ')', badgeColor: '#d97706' };
  return { total: total, avg: avg, statusText: 'راسب', badgeColor: '#dc2626' };
}

function updateDefaultAvatar(type) {
  const genderEl = document.getElementById(type + '-gender');
  const previewEl = document.getElementById(type + '-photo-preview');
  if (!genderEl || !previewEl) return;
  if (previewEl.dataset.customImage === "true") return;
  previewEl.src = genderEl.value === 'أنثى' ? AVATAR_GIRL : AVATAR_BOY;
}

function previewImage(input, previewId) {
  const preview = document.getElementById(previewId);
  if (input.files && input.files[0]) {
    const reader = new FileReader();
    reader.onload = function(e) {
      preview.src = e.target.result;
      preview.dataset.customImage = "true";
    };
    reader.readAsDataURL(input.files[0]);
  }
}

function calculateAgeFromBirthYear() {
  const byInput = document.getElementById('student-birth-year');
  const ageInput = document.getElementById('student-age');
  if (!byInput || !ageInput) return;
  const year = parseInt(toEnDigits(byInput.value));
  const currentYear = new Date().getFullYear();
  if (year && year > 1950 && year <= currentYear) {
    ageInput.value = (currentYear - year) + ' سنة';
  } else {
    ageInput.value = '';
  }
}

function editSchoolName() {
  const current = (document.getElementById('school-name-display').innerText || '').replace('🏫 ', '').trim();
  const next = prompt('أدخل اسم المدرسة الجديد:', current);
  if (next && next.trim()) {
    const clean = next.trim();
    localStorage.setItem('school_name', clean);
    document.getElementById('school-name-display').innerText = '🏫 ' + clean;
    const loginTitle = document.getElementById('login-school-title');
    if (loginTitle) loginTitle.innerText = clean;
  }
}

function editPrincipalName() {
  const current = localStorage.getItem('principal_name') || 'مدير المدرسة';
  const next = prompt('أدخل اسم مدير المدرسة للظهور في البطاقة الرسمية:', current);
  if (next && next.trim()) {
    localStorage.setItem('principal_name', next.trim());
    alert('✅ تم تحديث اسم مدير المدرسة');
  }
}

// ========================================================
// 3. إدارة البوابات المعزولة والهوية البصرية وعارض الصور
// ========================================================
function getPortalModeFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const p = params.get('portal');
  if (p === 'admin' || p === 'parent' || p === 'supervisor') return p;
  return 'school';
}

function applyPortalBrandingUI() {
  const adTitle = document.getElementById('portal-ad-title');
  const adText = document.getElementById('portal-ad-text');
  if (adTitle) adTitle.innerText = portalBranding.adTitle;
  if (adText) adText.innerText = portalBranding.adText;

  ['1', '2', '3'].forEach(function(num) {
    const imgEl = document.getElementById('gallery-img-' + num);
    if (imgEl && portalBranding['img' + num]) imgEl.src = portalBranding['img' + num];
  });

  const pAdTitle = document.getElementById('parent-ad-title');
  const pAdText = document.getElementById('parent-ad-text');
  const pGal1 = document.getElementById('parent-gal-1');
  const pGal2 = document.getElementById('parent-gal-2');
  if (pAdTitle) pAdTitle.innerText = '📢 ' + portalBranding.adTitle;
  if (pAdText) pAdText.innerText = portalBranding.adText;
  if (pGal1) pGal1.src = portalBranding.img1;
  if (pGal2) pGal2.src = portalBranding.img2;
}

function openGalleryLightbox(index) {
  currentLightboxIndex = index;
  const modal = document.getElementById('gallery-lightbox-modal');
  if (!modal) return;
  modal.style.display = 'flex';
  updateLightboxImage();
}

function closeGalleryLightbox() {
  const modal = document.getElementById('gallery-lightbox-modal');
  if (modal) modal.style.display = 'none';
}

function navigateGalleryLightbox(step) {
  currentLightboxIndex = (currentLightboxIndex + step + 3) % 3;
  updateLightboxImage();
}

function updateLightboxImage() {
  const imgs = [portalBranding.img1, portalBranding.img2, portalBranding.img3];
  const imgEl = document.getElementById('lightbox-active-img');
  const counterEl = document.getElementById('lightbox-counter');
  if (imgEl) imgEl.src = imgs[currentLightboxIndex] || '';
  if (counterEl) counterEl.innerText = 'صورة (' + (currentLightboxIndex + 1) + ' من 3) — استخدم الأسهم ◀ ▶ للتنقل أو Esc للإغلاق';
}

function configureIsolatedLoginGate() {
  const mode = getPortalModeFromUrl();
  const staffTabs = document.getElementById('school-staff-tabs');
  const iconEl = document.getElementById('login-portal-icon');
  const headingEl = document.getElementById('login-portal-heading');
  const subEl = document.getElementById('login-portal-sub');
  const indEl = document.getElementById('portal-mode-indicator');

  document.querySelectorAll('.login-role-form').forEach(function(f) { f.style.display = 'none'; });
  if (staffTabs) staffTabs.style.display = 'none';

  if (mode === 'admin') {
    if (iconEl) iconEl.innerText = '🛡️';
    if (headingEl) headingEl.innerText = 'بوابة مسؤول النظام (Admin)';
    if (subEl) subEl.innerText = 'دخول معزول وسري لإدارة النظام والصلاحيات';
    if (indEl) indEl.innerText = 'بوابة الآدمن السرية';
    document.getElementById('login-form-admin').style.display = 'block';
  } else if (mode === 'parent') {
    if (iconEl) iconEl.innerText = '👨‍👩‍👦';
    if (headingEl) headingEl.innerText = 'بوابة أولياء الأمور والطلاب';
    if (subEl) subEl.innerText = 'للاطلاع على الدرجات النهائية وسجل الحضور والغياب للطالب';
    if (indEl) indEl.innerText = 'بوابة أولياء الأمور';
    document.getElementById('login-form-parent').style.display = 'block';
  } else if (mode === 'supervisor') {
    if (iconEl) iconEl.innerText = '📋';
    if (headingEl) headingEl.innerText = 'بوابة الإشراف التربوي';
    if (subEl) subEl.innerText = 'دخول المشرفين الإداريين ومشرفي المواد الدراسية';
    if (indEl) indEl.innerText = 'بوابة الإشراف التربوي';
    document.getElementById('login-form-supervisor').style.display = 'block';
  } else {
    if (iconEl) iconEl.innerText = '🏫';
    if (headingEl) headingEl.innerText = 'بوابة الكادر المدرسي';
    if (subEl) subEl.innerText = 'تسجيل دخول مدير المدرسة والهيئة التدريسية';
    if (indEl) indEl.innerText = 'بوابة المدرسة';
    if (staffTabs) staffTabs.style.display = 'grid';
    document.getElementById('login-form-teacher').style.display = 'block';
  }
}

function selectLoginRole(role, btnEl) {
  document.querySelectorAll('.role-btn').forEach(function(b) { b.classList.remove('active'); });
  if (btnEl) btnEl.classList.add('active');
  document.querySelectorAll('.login-role-form').forEach(function(f) { f.style.display = 'none'; });
  const target = document.getElementById('login-form-' + role);
  if (target) target.style.display = 'block';
}

function populateLoginDropdowns() {
  const teacherSel = document.getElementById('login-teacher-select');
  if (teacherSel) {
    if (allTeachers.length === 0) {
      teacherSel.innerHTML = '<option value="demo_teacher">مدرس تجريبي (كلمة المرور: 1111)</option>';
    } else {
      teacherSel.innerHTML = allTeachers.map(function(t) {
        return '<option value="' + t.username + '">' + t.name + ' — مادة: ' + (t.subject || 'غير محددة') + '</option>';
      }).join('');
    }
  }

  const supSel = document.getElementById('login-supervisor-select');
  if (supSel) {
    let opts = '<option value="general">مشرف إداري عام (كافة المدرسين والنتائج)</option>';
    const uniqueSupSubjects = Array.from(new Set(supervisorVisits.filter(function(v) { return v.type === 'اختصاص مادة' && v.subject; }).map(function(v) { return v.subject; })));
    const allSubNames = Array.from(new Set([...allSubjects.map(function(s) { return s.subject_name; }), ...uniqueSupSubjects]));
    allSubNames.forEach(function(sub) {
      opts += '<option value="sub:' + sub + '">مشرف اختصاص مادة: (' + sub + ')</option>';
    });
    supSel.innerHTML = opts;
  }
}

function performLogin(role) {
  if (role === 'admin') {
    const u = document.getElementById('login-admin-user').value.trim();
    const p = document.getElementById('login-admin-pass').value;
    if (u !== authCredentials.adminUser || p !== authCredentials.adminPass) return alert('❌ اسم المستخدم أو كلمة مرور الآدمن غير صحيحة');
    currentSession = { role: 'admin', userId: 'admin', displayName: '🛡️ الآدمن (صلاحية كاملة)', subjectFilter: null };
  } else if (role === 'principal') {
    const u = document.getElementById('login-principal-user').value.trim();
    const p = document.getElementById('login-principal-pass').value;
    if (u !== authCredentials.principalUser || p !== authCredentials.principalPass) return alert('❌ اسم المستخدم أو كلمة مرور المدير غير صحيحة');
    currentSession = { role: 'principal', userId: 'principal', displayName: '👔 مدير المدرسة', subjectFilter: null };
  } else if (role === 'supervisor') {
    const u = document.getElementById('login-supervisor-user').value.trim();
    const p = document.getElementById('login-supervisor-pass').value;
    if (u !== authCredentials.supervisorUser || p !== authCredentials.supervisorPass) return alert('❌ اسم المستخدم أو كلمة مرور الإشراف غير صحيحة');
    const supChoice = document.getElementById('login-supervisor-select').value;
    if (supChoice.startsWith('sub:')) {
      const subName = supChoice.replace('sub:', '');
      currentSession = { role: 'supervisor', userId: 'supervisor', displayName: '📋 مشرف مادة (' + subName + ')', subjectFilter: subName };
    } else {
      currentSession = { role: 'supervisor', userId: 'supervisor', displayName: '📋 المشرف الإداري العام', subjectFilter: null };
    }
  } else if (role === 'teacher') {
    const tUser = document.getElementById('login-teacher-select').value;
    const tPass = document.getElementById('login-teacher-pass').value;
    const teacherPasswords = JSON.parse(localStorage.getItem('teacher_passwords') || '{}');
    if (tUser === 'demo_teacher') {
      if (tPass !== '1111') return alert('❌ كلمة المرور التجريبية هي: 1111');
      currentSession = { role: 'teacher', userId: 'demo_teacher', displayName: '👨‍🏫 مدرس تجريبي', subjectFilter: null };
    } else {
      const tObj = allTeachers.find(function(t) { return t.username === tUser; });
      const expectedPass = teacherPasswords[tUser] || '1111';
      if (tPass !== expectedPass) return alert('❌ كلمة مرور المدرس غير صحيحة (الافتراضية 1111)');
      currentSession = { role: 'teacher', userId: tUser, displayName: tObj ? '👨‍🏫 المدرس: ' + tObj.name : '👨‍🏫 المدرس', subjectFilter: tObj ? tObj.subject : null };
    }
  } else if (role === 'parent') {
    const q = toEnDigits(document.getElementById('login-parent-query').value.trim());
    if (!q) return alert('يرجى إدخال رقم القيد العام أو اسم الطالب');
    const student = allStudents.find(function(s) { return (s.reg_number && toEnDigits(s.reg_number) === q) || s.full_name.includes(q); });
    if (!student) return alert('⚠️ لم يتم العثور على طالب مطابق.');
    openParentPortal(student);
    return;
  }

  document.getElementById('login-gate-overlay').style.display = 'none';
  document.getElementById('parent-portal-view').style.display = 'none';
  document.getElementById('main-app-wrapper').style.display = 'block';
  applyRolePermissionsUI();
}

function logoutPortal() {
  document.getElementById('main-app-wrapper').style.display = 'none';
  document.getElementById('parent-portal-view').style.display = 'none';
  document.getElementById('login-gate-overlay').style.display = 'flex';
  configureIsolatedLoginGate();
  populateLoginDropdowns();
}

function applyRolePermissionsUI() {
  const badge = document.getElementById('active-user-badge');
  if (badge) badge.innerText = currentSession.displayName;

  const navBtns = document.querySelectorAll('#main-nav-tabs .nav-btn');
  const adminOnlyEls = document.querySelectorAll('.admin-only-el');

  if (currentSession.role === 'admin') {
    navBtns.forEach(function(b) { b.style.display = 'inline-block'; });
    adminOnlyEls.forEach(function(el) { el.style.display = 'inline-block'; });
    renderSettingsTab();
    switchTab('students-tab', document.querySelector('[data-tab="students-tab"]'));
    return;
  }

  adminOnlyEls.forEach(function(el) { el.style.display = 'none'; });
  const allowedTabs = rolePermissions[currentSession.role] || [];
  let firstAllowedBtn = null, firstAllowedTab = null;

  navBtns.forEach(function(b) {
    const tab = b.dataset.tab;
    if (tab !== 'settings-tab' && allowedTabs.includes(tab)) {
      b.style.display = 'inline-block';
      if (!firstAllowedBtn) { firstAllowedBtn = b; firstAllowedTab = tab; }
    } else {
      b.style.display = 'none';
    }
  });

  const tfRoleBox = document.getElementById('tf-role-selector-box');
  const tfAdminSubBox = document.getElementById('tf-admin-subject-box');
  if (currentSession.role === 'teacher') {
    const tfRoleSelect = document.getElementById('tf-viewer-role');
    if (tfRoleSelect) tfRoleSelect.value = currentSession.userId;
    if (tfRoleBox) tfRoleBox.style.display = 'none';
    if (tfAdminSubBox) tfAdminSubBox.style.display = currentSession.subjectFilter ? 'none' : 'block';
  } else {
    if (tfRoleBox) tfRoleBox.style.display = 'block';
    if (tfAdminSubBox) tfAdminSubBox.style.display = 'block';
  }

  if (firstAllowedTab) switchTab(firstAllowedTab, firstAllowedBtn);
}

function openParentPortal(st) {
  document.getElementById('login-gate-overlay').style.display = 'none';
  document.getElementById('main-app-wrapper').style.display = 'none';
  document.getElementById('parent-portal-view').style.display = 'block';

  const schoolName = (document.getElementById('school-name-display').innerText || '').replace('🏫 ', '').trim();
  document.getElementById('parent-portal-school-name').innerText = schoolName + ' — وزارة التربية العراقية';

  const principalName = localStorage.getItem('principal_name') || 'مدير المدرسة';
  const currentYear = new Date().getFullYear();

  const stageSubjectNames = allSubjects.filter(function(s) { return s.stage_name === st.stage; }).map(function(s) { return s.subject_name; });
  const allDisplaySubjects = Array.from(new Set([...stageSubjectNames, ...Object.keys(st.detailed_grades || {}), ...Object.keys(st.grades || {})]));
  if (allDisplaySubjects.length === 0) allDisplaySubjects.push('التربية الإسلامية', 'اللغة العربية', 'اللغة الإنكليزية', 'الاجتماعيات', 'الرياضيات', 'الأحياء', 'الكيمياء', 'الفيزياء', 'الحاسوب');

  let rowsHtml = '', grandTotal = 0, failedD1 = [], failedD2 = [];
  allDisplaySubjects.forEach(function(subName) {
    const rec = (st.detailed_grades && st.detailed_grades[subName]) ? st.detailed_grades[subName] : {};
    const calc = computeIraqiSubjectRecord(rec);
    const fallbackGrade = (st.grades && st.grades[subName] !== undefined) ? Number(toEnDigits(st.grades[subName])) : 0;
    const finalD1 = calc.final_grade || fallbackGrade;
    const afterIkmal = calc.needs_ikmal && calc.after_ikmal ? calc.after_ikmal : '';
    const effective = afterIkmal ? Number(afterIkmal) : finalD1;

    if (effective > 0) grandTotal += effective;
    if (finalD1 > 0 && finalD1 < 50) failedD1.push(subName);
    if (effective > 0 && effective < 50) failedD2.push(subName);

    rowsHtml += '<tr><td style="font-weight:bold; background:#fef9c3;">' + subName + '</td><td dir="ltr">' + (calc.term1_avg ? toEnDigits(calc.term1_avg) : '-') + '</td><td dir="ltr">' + (calc.midyear ? toEnDigits(calc.midyear) : '-') + '</td><td dir="ltr">' + (calc.term2_avg ? toEnDigits(calc.term2_avg) : '-') + '</td><td dir="ltr" style="font-weight:bold;">' + (calc.saee ? toEnDigits(calc.saee) : '-') + '</td><td dir="ltr">' + (calc.final_exam ? toEnDigits(calc.final_exam) : '-') + '</td><td dir="ltr" style="font-weight:bold; color:#1d4ed8;">' + (finalD1 ? toEnDigits(finalD1) : '-') + '</td><td dir="ltr">' + (calc.needs_ikmal ? (calc.ikmal_exam ? toEnDigits(calc.ikmal_exam) : '-') : '-') + '</td><td dir="ltr" style="font-weight:bold; color:#15803d;">' + (afterIkmal ? toEnDigits(afterIkmal) : '-') + '</td></tr>';
  });

  const isPassedD1 = failedD1.length === 0;
  const d1ResultText = isPassedD1 ? 'ناجح (الدور الأول)' : (failedD1.length <= 2 ? 'مكمل بـ (' + failedD1.join('، ') + ')' : 'راسب');
  const d2ResultText = failedD2.length === 0 ? 'ناجح (الدور الثاني)' : 'راسب';
  const resultSummaryHtml = isPassedD1
    ? '<div style="margin-top:14px; border:1px solid #1e3a8a; padding:10px; border-radius:6px; background:#ffffff; text-align:center;"><strong>النتيجة النهائية:</strong> <span style="color:#16a34a; font-weight:bold; font-size:15px;">' + d1ResultText + '</span></div>'
    : '<div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px; margin-top:14px; border:1px solid #1e3a8a; padding:10px; border-radius:6px; background:#ffffff;"><div><strong>نتيجة الدور الأول:</strong> <span style="color:#d97706; font-weight:bold;">' + d1ResultText + '</span></div><div><strong>نتيجة الدور الثاني:</strong> <span style="color:#15803d; font-weight:bold;">' + d2ResultText + '</span></div></div>';

  const attEntries = Object.entries(st.attendance_log || {});
  const absences = attEntries.filter(function(item) { return item[1].status === 'غائب'; });
  const attHtml = attEntries.length === 0
    ? '<p style="color:#64748b;">انتظام كامل — لا توجد أيام غياب مسجلة للطالب.</p>'
    : attEntries.map(function(item) { return '<div style="padding:5px 0; border-bottom:1px dashed #cbd5e1;">📅 <strong>التاريخ (<span dir="ltr">' + toEnDigits(item[0]) + '</span>):</strong> ' + item[1].status + '</div>'; }).join('');

  document.getElementById('parent-portal-content').innerHTML =
    '<div class="iraqi-card"><div style="text-align:center; background:#1e3a8a; color:white; padding:8px; border-radius:6px; margin-bottom:12px;"><h2 style="margin:0;">بطاقة الدرجات النهائية للعام الدراسي (' + toEnDigits(currentYear - 1) + ' - ' + toEnDigits(currentYear) + ')</h2></div><div class="iraqi-card-header"><div><p style="margin:4px 0;"><strong>اسم الطالب:</strong> ' + st.full_name + '</p><p style="margin:4px 0;"><strong>صفه وشعبته:</strong> ' + st.stage + ' — شعبة (' + st.section + ')</p><p style="margin:4px 0;"><strong>رقم القيد:</strong> <span dir="ltr">' + (toEnDigits(st.reg_number) || '-') + '</span></p></div><div style="text-align:center;"><div style="font-size:28px;">🇮🇶</div><strong style="color:#1e3a8a;">وزارة التربية العراقية</strong></div><div style="text-align:left;"><p style="margin:4px 0;"><strong>حالة الدوام:</strong> ' + (st.status || 'مستمر بالدراسة') + '</p><p style="margin:4px 0;"><strong>إدارة المدرسة:</strong> ' + schoolName + '</p></div></div><table class="iraqi-table" style="width:100%;"><thead><tr><th>الدروس</th><th>معدل ف1</th><th>نصف السنة</th><th>معدل ف2</th><th>السعي السنوي</th><th>أخير السنة</th><th>الدرجة النهائية</th><th>الإكمال</th><th>بعد الإكمال</th></tr></thead><tbody>' + rowsHtml + '<tr style="background:#fef08a; font-weight:bold;"><td>المجموع الكلي</td><td colspan="8" dir="ltr" style="font-size:16px; color:#1e3a8a;">' + toEnDigits(grandTotal) + '</td></tr></tbody></table>' + resultSummaryHtml + '<div style="display:flex; justify-content:space-between; margin-top:20px; padding-top:10px; font-weight:bold;"><span>توقيع ولي الأمر: ...................</span><span>مدير المدرسة: ' + principalName + '</span></div></div>' +
    '<div class="card-box no-print" style="margin-top: 14px;"><h3>📅 سجل الحضور والغياب للطالب (إجمالي أيام الغياب: <span dir="ltr">' + toEnDigits(absences.length) + '</span>)</h3><div style="margin-top: 8px;">' + attHtml + '</div></div>';
}

// ========================================================
// 4. دوال الواجهة والتنقل والسحب + المزامنة مع Supabase
// ========================================================
function showStatusBanner(msg, isError) {
  const bar = document.getElementById('db-status-bar');
  if (!bar) return;
  bar.style.display = 'block';
  bar.style.background = isError ? '#fee2e2' : '#dcfce7';
  bar.style.color = isError ? '#991b1b' : '#166534';
  bar.innerText = msg;
}

function setLayoutMode(mode) {
  currentLayoutMode = mode;
  const rightBox = document.getElementById('right-panel-box');
  const leftBox = document.getElementById('left-panel-box');
  const resizer = document.getElementById('panel-resizer');
  if (!rightBox || !leftBox) return;

  if (mode === 'split') {
    rightBox.style.display = 'block'; leftBox.style.display = 'block';
    rightBox.style.width = '38%'; rightBox.style.flex = 'none'; leftBox.style.flex = '1';
    if (resizer) resizer.style.display = 'flex';
  } else if (mode === 'full-left') {
    rightBox.style.display = 'none'; if (resizer) resizer.style.display = 'none';
    leftBox.style.display = 'block'; leftBox.style.width = '100%'; leftBox.style.flex = '1';
  } else if (mode === 'full-right') {
    leftBox.style.display = 'none'; if (resizer) resizer.style.display = 'none';
    rightBox.style.display = 'block'; rightBox.style.width = '100%'; rightBox.style.flex = '1';
  }
}

function toggleHeaderExpand() {
  setLayoutMode(currentLayoutMode === 'full-left' ? 'split' : 'full-left');
}

function switchTab(tabId, btnEl) {
  currentActiveTab = tabId;
  document.querySelectorAll('#main-nav-tabs .nav-btn').forEach(function(b) { b.classList.remove('active'); });
  if (btnEl) btnEl.classList.add('active');

  document.querySelectorAll('.panel-right .tab-section, .panel-left .tab-section').forEach(function(s) {
    s.classList.remove('active');
  });

  const rightSec = document.getElementById('right-' + tabId);
  const leftSec = document.getElementById('left-' + tabId);
  if (rightSec) rightSec.classList.add('active');
  if (leftSec) leftSec.classList.add('active');

  if (tabId === 'sections-tab') showStagesOverview();
  if (tabId === 'subjects-tab') renderSubjectsSummary();
  if (tabId === 'teacher-field-tab') renderTeacherField();
  if (tabId === 'principal-tab') renderPrincipalDashboard();
  if (tabId === 'supervisor-tab') renderSupervisorDashboard();
  if (tabId === 'results-tab') renderResultsTab();
  if (tabId === 'settings-tab') renderSettingsTab();
}

function switchSubjectSubView(viewName) {
  document.querySelectorAll('.subject-subview').forEach(function(el) { el.style.display = 'none'; });
  const target = document.getElementById('subview-' + viewName);
  if (target) target.style.display = 'block';
}

function switchTfSubView(viewName) {
  document.querySelectorAll('.tf-subview').forEach(function(el) { el.style.display = 'none'; });
  const target = document.getElementById('tf-subview-' + viewName);
  if (target) target.style.display = 'block';
}

function switchPrincipalSubView(viewName) {
  ['grades-audit', 'staff-attendance', 'governance-log'].forEach(function(v) {
    const el = document.getElementById('principal-subview-' + v);
    if (el) el.style.display = (v === viewName) ? 'block' : 'none';
  });
}

function switchSupervisorSubView(viewName) {
  ['visits-log', 'teachers-overview'].forEach(function(v) {
    const el = document.getElementById('supervisor-subview-' + v);
    if (el) el.style.display = (v === viewName) ? 'block' : 'none';
  });
}

function initResizer() {
  const resizer = document.getElementById('panel-resizer');
  const rightPanel = document.getElementById('right-panel-box');
  const workspace = document.getElementById('main-workspace');
  if (!resizer || !rightPanel || !workspace) return;

  let isDragging = false;
  resizer.addEventListener('mousedown', function(e) {
    isDragging = true;
    resizer.classList.add('active');
    document.body.style.cursor = 'col-resize';
  });
  document.addEventListener('mousemove', function(e) {
    if (!isDragging) return;
    const rect = workspace.getBoundingClientRect();
    const offsetFromRight = rect.right - e.clientX;
    const pct = Math.min(75, Math.max(20, (offsetFromRight / rect.width) * 100));
    rightPanel.style.width = pct + '%';
  });
  document.addEventListener('mouseup', function() {
    if (isDragging) {
      isDragging = false;
      resizer.classList.remove('active');
      document.body.style.cursor = '';
    }
  });
}

async function refreshAllData() {
  if (!supabaseClient) {
    renderAllViews();
    return;
  }
  try {
    const [stRes, tRes, subRes] = await Promise.all([
      supabaseClient.from(STUDENTS_TABLE).select('*').order('id', { ascending: false }),
      supabaseClient.from(TEACHERS_TABLE).select('*').order('id', { ascending: false }),
      supabaseClient.from(SUBJECTS_TABLE).select('*').order('id', { ascending: false })
    ]);

    if (stRes.error || tRes.error || subRes.error) {
      const errMsg = (stRes.error || tRes.error || subRes.error).message;
      showStatusBanner('⚠️ تنبيه قاعدة البيانات السحابية (' + errMsg + ') — تم تحميل البيانات المحفوظة محلياً بأمان.', true);
    } else {
      if (stRes.data && stRes.data.length > 0) allStudents = stRes.data;
      if (tRes.data && tRes.data.length > 0) allTeachers = tRes.data;
      if (subRes.data && subRes.data.length > 0) allSubjects = subRes.data;
      saveToLocalFallback();
      showStatusBanner('✅ متصل بقاعدة البيانات السحابية Supabase ومزامن محلياً بنجاح.', false);
    }
  } catch (err) {
    showStatusBanner('⚠️ تعذر الوصول للسحابة — النظام يعمل بالوضع المحلي المحفوظ تلقائياً.', true);
  }
  renderAllViews();
}

function renderAllViews() {
  syncDynamicStagesAndSectionsUI();
  populateLoginDropdowns();
  populateDropdowns();
  renderStudentsTable();
  renderTeachersList();
  renderSubjectsSummary();
  renderHolidays();
  renderTeacherField();
  renderPrincipalDashboard();
  renderSupervisorDashboard();
  renderResultsTab();
  renderSettingsTab();
}
// ========================================================
// 5. إدارة قيد الطلاب (حفظ مزدوج فوري محلي + Supabase)
// ========================================================
async function saveStudent() {
  const id = document.getElementById('student-id').value;
  const fullName = document.getElementById('student-name').value.trim();
  if (!fullName) return alert('⚠️ يرجى إدخال اسم الطالب الثلاثي واللقب');

  const preview = document.getElementById('student-photo-preview');
  const payload = {
    full_name: fullName,
    reg_number: toEnDigits(document.getElementById('student-reg-number').value.trim()),
    gender: document.getElementById('student-gender').value,
    birth_year: toEnDigits(document.getElementById('student-birth-year').value.trim()),
    stage: document.getElementById('student-stage').value,
    section: document.getElementById('student-section').value,
    status: document.getElementById('student-status').value,
    behavior: document.getElementById('student-behavior').value,
    phone_address: document.getElementById('student-phone').value.trim(),
    notes: document.getElementById('student-notes').value.trim(),
    photo_url: preview ? preview.src : AVATAR_BOY
  };

  let localRecord = null;
  if (id) {
    const idx = allStudents.findIndex(function(s) { return s.id == id; });
    if (idx !== -1) {
      allStudents[idx] = Object.assign({}, allStudents[idx], payload);
      localRecord = allStudents[idx];
    }
  } else {
    localRecord = Object.assign({ id: Date.now(), grades: {}, detailed_grades: {}, attendance_log: {} }, payload);
    allStudents.unshift(localRecord);
  }
  saveToLocalFallback();
  renderAllViews();
  resetStudentForm();

  if (supabaseClient) {
    try {
      if (id) {
        const { error } = await supabaseClient.from(STUDENTS_TABLE).update(payload).eq('id', id);
        if (error) {
          showStatusBanner('💾 تم حفظ الطالب محلياً. (ملاحظة Supabase: ' + error.message + ')', true);
        } else {
          showStatusBanner('✅ تم حفظ وتحديث قيد الطالب (' + fullName + ') محلياً وفي السحابة.', false);
        }
      } else {
        const insertPayload = Object.assign({}, payload, { grades: {}, detailed_grades: {}, attendance_log: {} });
        const { data, error } = await supabaseClient.from(STUDENTS_TABLE).insert([insertPayload]).select();
        if (error) {
          showStatusBanner('💾 تم حفظ الطالب محلياً. (ملاحظة Supabase: ' + error.message + ')', true);
        } else if (data && data[0] && localRecord) {
          localRecord.id = data[0].id;
          saveToLocalFallback();
          renderAllViews();
          showStatusBanner('✅ تم حفظ قيد الطالب (' + fullName + ') في السحابة بنجاح.', false);
        }
      }
    } catch (e) {
      showStatusBanner('💾 تم حفظ الطالب محلياً بنجاح (وضع عدم الاتصال بالسحابة).', true);
    }
  } else {
    showStatusBanner('💾 تم حفظ قيد الطالب (' + fullName + ') في ذاكرة المتصفح بنجاح.', false);
  }
}

function editStudentById(id) {
  if (currentSession.role === 'teacher' || currentSession.role === 'supervisor') return;
  const st = allStudents.find(function(s) { return s.id == id; });
  if (!st) return;

  switchTab('students-tab', document.querySelector('[data-tab="students-tab"]'));
  document.getElementById('student-id').value = st.id;
  document.getElementById('student-name').value = st.full_name;
  document.getElementById('student-reg-number').value = toEnDigits(st.reg_number || '');
  document.getElementById('student-gender').value = st.gender || 'ذكر';
  document.getElementById('student-birth-year').value = toEnDigits(st.birth_year || '');
  calculateAgeFromBirthYear();
  document.getElementById('student-stage').value = st.stage;
  document.getElementById('student-section').value = st.section;
  document.getElementById('student-status').value = st.status || 'مستمر بالدراسة';
  document.getElementById('student-behavior').value = st.behavior || 'لم يُقيّم بعد';
  document.getElementById('student-phone').value = st.phone_address || '';
  document.getElementById('student-notes').value = st.notes || '';

  const preview = document.getElementById('student-photo-preview');
  const hasCustom = st.photo_url && !st.photo_url.startsWith('data:image/svg+xml');
  preview.src = hasCustom ? st.photo_url : (st.gender === 'أنثى' ? AVATAR_GIRL : AVATAR_BOY);
  preview.dataset.customImage = hasCustom ? "true" : "";
}

function resetStudentForm() {
  document.getElementById('student-id').value = '';
  document.getElementById('student-name').value = '';
  document.getElementById('student-reg-number').value = '';
  document.getElementById('student-birth-year').value = '';
  document.getElementById('student-age').value = '';
  document.getElementById('student-status').value = 'مستمر بالدراسة';
  document.getElementById('student-behavior').value = 'لم يُقيّم بعد';
  document.getElementById('student-phone').value = '';
  document.getElementById('student-notes').value = '';
  document.getElementById('student-photo-file').value = '';
  const preview = document.getElementById('student-photo-preview');
  delete preview.dataset.customImage;
  updateDefaultAvatar('student');
  document.getElementById('student-name').focus();
}

async function deleteStudent(id) {
  const st = allStudents.find(function(s) { return s.id == id; });
  if (!st) return;
  if (!confirm('⚠️ هل أنت متأكد من حذف قيد الطالب (' + st.full_name + ') نهائياً؟')) return;

  allStudents = allStudents.filter(function(s) { return s.id != id; });
  saveToLocalFallback();
  renderAllViews();

  if (supabaseClient) {
    await supabaseClient.from(STUDENTS_TABLE).delete().eq('id', id);
  }
}

function renderStudentsTable() {
  const searchEl = document.getElementById('search-student-input');
  const q = searchEl ? toEnDigits(searchEl.value.trim()) : '';
  const tbody = document.getElementById('students-tbody');
  if (!tbody) return;
  tbody.innerHTML = '';

  const currentYear = new Date().getFullYear();
  const filtered = allStudents.filter(function(s) {
    return (s.full_name || '').includes(q) || toEnDigits(s.reg_number || '').includes(q);
  });

  filtered.forEach(function(st) {
    const hasCustom = st.photo_url && !st.photo_url.startsWith('data:image/svg+xml');
    const avatar = hasCustom ? st.photo_url : (st.gender === 'أنثى' ? AVATAR_GIRL : AVATAR_BOY);
    const gradesSummary = st.grades && Object.keys(st.grades).length > 0
      ? Object.entries(st.grades).map(function(item) { return item[0] + ': ' + toEnDigits(item[1]); }).join(' | ')
      : 'لا توجد درجات';
    const statusBadge = (st.status === 'منقطع' || st.status === 'مفصول')
      ? '<span style="color:#dc2626; font-weight:bold;">' + st.status + '</span>'
      : '<span style="color:#16a34a; font-weight:bold;">' + (st.status || 'مستمر بالدراسة') + '</span>';
    const birthAgeText = st.birth_year ? toEnDigits(st.birth_year) + ' (' + toEnDigits(currentYear - parseInt(toEnDigits(st.birth_year))) + ' سنة)' : '-';

    tbody.innerHTML +=
      '<tr>' +
        '<td><img src="' + avatar + '" style="width:40px; height:40px; border-radius:50%; object-fit:cover;"></td>' +
        '<td dir="ltr" style="text-align:right;"><strong>' + (toEnDigits(st.reg_number) || '-') + '</strong></td>' +
        '<td><span class="clickable-name" onclick="editStudentById(' + st.id + ')">' + st.full_name + '</span></td>' +
        '<td>' + birthAgeText + '</td>' +
        '<td>' + st.stage + ' (' + st.section + ')</td>' +
        '<td>' + statusBadge + '</td>' +
        '<td><strong>' + (st.behavior || 'لم يُقيّم بعد') + '</strong></td>' +
        '<td class="grade-col">' + gradesSummary + '</td>' +
        '<td class="no-print"><button type="button" class="btn btn-blue" onclick="editStudentById(' + st.id + ')">تعديل</button> <button type="button" class="btn btn-danger" onclick="deleteStudent(' + st.id + ')">حذف</button></td>' +
      '</tr>';
  });
}

function filterStudentsTable() { renderStudentsTable(); }

// ========================================================
// 6. إدارة المراحل والشعب والتدقيق
// ========================================================
function saveStagesAndSectionsToStorage() {
  localStorage.setItem('school_stages', JSON.stringify(schoolStages));
  localStorage.setItem('school_sections', JSON.stringify(schoolSections));
  syncDynamicStagesAndSectionsUI();
}

function syncDynamicStagesAndSectionsUI() {
  document.querySelectorAll('.dynamic-stage-select').forEach(function(sel) {
    const prev = sel.value;
    sel.innerHTML = schoolStages.map(function(st) { return '<option value="' + st + '">' + st + '</option>'; }).join('');
    if (prev && schoolStages.includes(prev)) sel.value = prev;
  });
  document.querySelectorAll('.dynamic-stage-select-with-all').forEach(function(sel) {
    const prev = sel.value || 'all';
    sel.innerHTML = '<option value="all">جميع المراحل</option>' + schoolStages.map(function(st) { return '<option value="' + st + '">' + st + '</option>'; }).join('');
    sel.value = (prev === 'all' || schoolStages.includes(prev)) ? prev : 'all';
  });
  document.querySelectorAll('.dynamic-section-select').forEach(function(sel) {
    const prev = sel.value;
    sel.innerHTML = schoolSections.map(function(sec) { return '<option value="' + sec + '">شعبة ' + sec + '</option>'; }).join('');
    if (prev && schoolSections.includes(prev)) sel.value = prev;
  });
  document.querySelectorAll('.dynamic-section-select-with-all').forEach(function(sel) {
    const prev = sel.value || 'all';
    sel.innerHTML = '<option value="all">جميع الشعب</option>' + schoolSections.map(function(sec) { return '<option value="' + sec + '">شعبة ' + sec + '</option>'; }).join('');
    sel.value = (prev === 'all' || schoolSections.includes(prev)) ? prev : 'all';
  });

  const stagesCbBox = document.getElementById('stages-checkboxes');
  if (stagesCbBox) stagesCbBox.innerHTML = schoolStages.map(function(st) { return '<label><input type="checkbox" class="stage-cb" value="' + st + '" onchange="toggleSections()"> ' + st + '</label>'; }).join('');
  const sectionsCbBox = document.getElementById('sections-checkboxes-list');
  if (sectionsCbBox) sectionsCbBox.innerHTML = schoolSections.map(function(sec) { return '<label><input type="checkbox" class="section-cb" value="' + sec + '" onchange="syncAllSectionsCheckbox()"> شعبة ' + sec + '</label>'; }).join('');

  const tagsBox = document.getElementById('manage-sections-tags');
  if (tagsBox) {
    tagsBox.innerHTML = schoolSections.map(function(sec, idx) {
      return '<span style="background:#eff6ff; border:1px solid #93c5fd; color:#1e3a8a; padding:4px 8px; border-radius:8px; font-size:12px; display:inline-flex; align-items:center; gap:6px;"><strong>شعبة (' + sec + ')</strong><span style="cursor:pointer; color:#0284c7;" onclick="editSectionName(' + idx + ')">✏️</span><span style="cursor:pointer; color:#dc2626; font-weight:bold;" onclick="deleteSectionByIndex(' + idx + ')">×</span></span>';
    }).join('');
  }
}

function addNewStage() {
  const input = document.getElementById('new-stage-name-input');
  const val = input.value.trim();
  if (!val) return alert('يرجى كتابة اسم المرحلة الجديدة');
  if (schoolStages.includes(val)) return alert('هذه المرحلة موجودة مسبقاً');
  schoolStages.push(val);
  input.value = '';
  saveStagesAndSectionsToStorage();
  showStagesOverview();
}

function editStageName(idx, event) {
  if (event) event.stopPropagation();
  const oldName = schoolStages[idx];
  const newName = prompt('تعديل اسم المرحلة:', oldName);
  if (!newName || !newName.trim() || newName.trim() === oldName) return;
  const clean = newName.trim();
  schoolStages[idx] = clean;
  allStudents.forEach(function(s) { if (s.stage === oldName) s.stage = clean; });
  saveToLocalFallback();
  saveStagesAndSectionsToStorage();
  renderAllViews();
}

function deleteStageByIndex(idx, event) {
  if (event) event.stopPropagation();
  const target = schoolStages[idx];
  if (allStudents.some(function(s) { return s.stage === target; })) return alert('⚠️ لا يمكن حذف مرحلة تحتوي على طلاب.');
  if (!confirm('حذف مرحلة (' + target + ')؟')) return;
  schoolStages.splice(idx, 1);
  saveStagesAndSectionsToStorage();
  showStagesOverview();
}

function addNewSection() {
  const input = document.getElementById('new-section-name-input');
  const val = input.value.trim();
  if (!val || schoolSections.includes(val)) return;
  schoolSections.push(val);
  input.value = '';
  saveStagesAndSectionsToStorage();
  renderAllViews();
}

function editSectionName(idx, event) {
  if (event) event.stopPropagation();
  const oldSec = schoolSections[idx];
  const newSec = prompt('تعديل رمز الشعبة:', oldSec);
  if (!newSec || !newSec.trim()) return;
  schoolSections[idx] = newSec.trim();
  allStudents.forEach(function(s) { if (s.section === oldSec) s.section = newSec.trim(); });
  saveToLocalFallback();
  saveStagesAndSectionsToStorage();
  renderAllViews();
}

function deleteSectionByIndex(idx, event) {
  if (event) event.stopPropagation();
  if (schoolSections.length <= 1) return;
  const target = schoolSections[idx];
  if (allStudents.some(function(s) { return s.section === target; })) return alert('⚠️ لا يمكن حذف شعبة تحتوي على طلاب.');
  schoolSections.splice(idx, 1);
  saveStagesAndSectionsToStorage();
  renderAllViews();
}

function showStagesOverview() {
  selectedAuditStage = null;
  selectedAuditSection = null;
  document.getElementById('stages-cards-grid').style.display = 'grid';
  document.getElementById('stage-sections-grid').style.display = 'none';
  document.getElementById('section-students-view').style.display = 'none';
  document.getElementById('sections-breadcrumb').innerHTML = '<span class="stat-badge" style="background:#1e293b;">إجمالي طلاب المدرسة: ' + toEnDigits(allStudents.length) + ' طالب</span>';

  document.getElementById('stages-cards-grid').innerHTML = schoolStages.map(function(stg, idx) {
    const stageStudents = allStudents.filter(function(s) { return s.stage === stg; });
    const secLines = schoolSections.map(function(sec) {
      const count = stageStudents.filter(function(s) { return s.section === sec; }).length;
      return '<div style="display:flex; justify-content:space-between; padding:3px 0; border-bottom:1px dashed #e2e8f0; font-size:13px;"><span>شعبة (' + sec + '):</span><strong>' + toEnDigits(count) + ' طالب</strong></div>';
    }).join('');
    return '<div class="card-box" onclick="openStageSections(\'' + stg + '\')" style="cursor:pointer; border:2px solid #cbd5e1; margin-bottom:0;"><div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;"><h3 style="color:#1e3a8a; font-size:15px;">🏫 ' + stg + '</h3><div class="no-print"><button type="button" class="btn btn-warning" style="padding:2px 6px; font-size:11px;" onclick="editStageName(' + idx + ', event)">✏️</button> <button type="button" class="btn btn-danger" style="padding:2px 6px; font-size:11px;" onclick="deleteStageByIndex(' + idx + ', event)">🗑️</button></div></div><div style="background:#eff6ff; color:#1d4ed8; padding:4px; border-radius:6px; font-size:12px; font-weight:bold; margin-bottom:8px; text-align:center;">الإجمالي: ' + toEnDigits(stageStudents.length) + ' طالب</div>' + secLines + '</div>';
  }).join('');
}

function openStageSections(stageName) {
  selectedAuditStage = stageName;
  selectedAuditSection = null;
  document.getElementById('stages-cards-grid').style.display = 'none';
  document.getElementById('stage-sections-grid').style.display = 'grid';
  document.getElementById('section-students-view').style.display = 'none';
  document.getElementById('sections-breadcrumb').innerHTML = '<span class="stat-badge" style="background:#1e293b;">' + stageName + '</span><button type="button" class="btn btn-dark" onclick="showStagesOverview()">🔙 العودة (Esc)</button>';

  document.getElementById('stage-sections-grid').innerHTML = schoolSections.map(function(sec) {
    const count = allStudents.filter(function(s) { return s.stage === stageName && s.section === sec; }).length;
    return '<div class="card-box" onclick="openSectionStudents(\'' + stageName + '\', \'' + sec + '\')" style="cursor:pointer; text-align:center; border:2px solid #93c5fd;"><h2 style="color:#1d4ed8;">شعبة (' + sec + ')</h2><div style="font-size:22px; font-weight:bold; margin:8px 0;">' + toEnDigits(count) + ' طالب</div></div>';
  }).join('');
}

function openSectionStudents(stageName, sectionName) {
  selectedAuditStage = stageName;
  selectedAuditSection = sectionName;
  document.getElementById('stages-cards-grid').style.display = 'none';
  document.getElementById('stage-sections-grid').style.display = 'none';
  document.getElementById('section-students-view').style.display = 'block';
  const list = allStudents.filter(function(s) { return s.stage === stageName && s.section === sectionName; });
  document.getElementById('sections-breadcrumb').innerHTML = '<span class="stat-badge" style="background:#1e293b;">' + stageName + ' — شعبة (' + sectionName + ')</span><button type="button" class="btn btn-blue" onclick="openStageSections(\'' + stageName + '\')">🔙 شعب ' + stageName + '</button>';
  renderAuditRows(list);
}

function searchInAuditView() {
  const q = document.getElementById('audit-student-name').value.trim();
  if (!q) return showStagesOverview();
  document.getElementById('stages-cards-grid').style.display = 'none';
  document.getElementById('stage-sections-grid').style.display = 'none';
  document.getElementById('section-students-view').style.display = 'block';
  renderAuditRows(allStudents.filter(function(s) { return s.full_name.includes(q); }));
}

function renderAuditRows(studentsList) {
  const tbody = document.getElementById('audit-tbody');
  tbody.innerHTML = studentsList.map(function(st) {
    const gradesText = st.grades && Object.keys(st.grades).length > 0 ? Object.entries(st.grades).map(function(i) { return '<strong>' + i[0] + ':</strong> ' + toEnDigits(i[1]); }).join(' | ') : 'لا توجد درجات';
    const resObj = getStudentOverallResult(st);
    const secOptions = schoolSections.map(function(sec) { return '<option value="' + sec + '" ' + (st.section === sec ? 'disabled' : '') + '>شعبة ' + sec + '</option>'; }).join('');
    return '<tr><td><span class="clickable-name" onclick="editStudentById(' + st.id + ')">' + st.full_name + '</span></td><td>' + st.stage + ' - شعبة ' + st.section + '</td><td class="grade-col">' + gradesText + '</td><td class="grade-col"><span style="color:' + resObj.badgeColor + '; font-weight:bold;">' + resObj.statusText + '</span></td><td>' + (st.status || 'مستمر بالدراسة') + '</td><td class="no-print"><select onchange="transferStudentSection(' + st.id + ', this.value)"><option value="">نقل إلى...</option>' + secOptions + '</select></td></tr>';
  }).join('');
}

async function transferStudentSection(studentId, newSection) {
  if (!newSection) return;
  const st = allStudents.find(function(s) { return s.id == studentId; });
  if (!st) return;
  st.section = newSection;
  saveToLocalFallback();
  renderAllViews();
  if (supabaseClient) {
    await supabaseClient.from(STUDENTS_TABLE).update({ section: newSection }).eq('id', studentId);
  }
}

// ========================================================
// 7. إدارة الملاك والمدرسين (حفظ مزدوج فوري محلي + Supabase)
// ========================================================
function toggleAllStages(masterCb) { document.querySelectorAll('.stage-cb').forEach(function(cb) { cb.checked = masterCb.checked; }); toggleSections(); }
function toggleAllSections(masterCb) { document.querySelectorAll('.section-cb').forEach(function(cb) { cb.checked = masterCb.checked; }); }
function syncAllSectionsCheckbox() {
  const allSecCbs = Array.from(document.querySelectorAll('.section-cb'));
  const allSecMaster = document.getElementById('select-all-sections');
  if (allSecMaster) allSecMaster.checked = allSecCbs.length > 0 && allSecCbs.every(function(c) { return c.checked; });
}

function toggleSections() {
  const allStageCbs = Array.from(document.querySelectorAll('.stage-cb'));
  const checked = allStageCbs.filter(function(c) { return c.checked; });
  const allStagesMaster = document.getElementById('select-all-stages');
  if (allStagesMaster) allStagesMaster.checked = allStageCbs.length > 0 && checked.length === allStageCbs.length;
  document.getElementById('sections-container').style.display = checked.length > 0 ? 'block' : 'none';
}

function getSelectedStagesAndSections() {
  const allStageCbs = Array.from(document.querySelectorAll('.stage-cb'));
  const allSecCbs = Array.from(document.querySelectorAll('.section-cb'));
  const stages = allStageCbs.filter(function(c) { return c.checked; }).map(function(c) { return c.value; });
  const sections = allSecCbs.filter(function(c) { return c.checked; }).map(function(c) { return c.value; });
  if (stages.length === 0) return 'غير محدد';
  const stageText = (stages.length === allStageCbs.length) ? 'جميع المراحل' : stages.join('، ');
  const secText = sections.length > 0 ? ((sections.length === allSecCbs.length) ? ' / شعبة (جميع الشعب)' : ' / شعبة (' + sections.join('، ') + ')') : '';
  return stageText + secText;
}

function setCheckboxesFromSavedText(text) {
  document.querySelectorAll('.stage-cb, .section-cb').forEach(function(c) { c.checked = false; });
  if (!text || text === 'غير محدد') return toggleSections();
  const parts = text.split(' / شعبة ');
  if (parts[0] && parts[0].includes('جميع المراحل')) document.querySelectorAll('.stage-cb').forEach(function(c) { c.checked = true; });
  else {
    const savedStages = (parts[0] || '').split('، ').map(function(s) { return s.trim(); });
    document.querySelectorAll('.stage-cb').forEach(function(c) { if (savedStages.includes(c.value)) c.checked = true; });
  }
  toggleSections();
  if (parts[1] && parts[1].includes('جميع الشعب')) document.querySelectorAll('.section-cb').forEach(function(c) { c.checked = true; });
  else {
    const savedSecs = (parts[1] || '').replace(/[()]/g, '').split('، ').map(function(s) { return s.trim(); });
    document.querySelectorAll('.section-cb').forEach(function(c) { if (savedSecs.includes(c.value)) c.checked = true; });
  }
  syncAllSectionsCheckbox();
}

async function saveTeacher() {
  const id = document.getElementById('teacher-id').value;
  const teacherName = document.getElementById('teacher-name').value.trim();
  if (!teacherName) return alert('⚠️ يرجى إدخال اسم المدرس');

  const preview = document.getElementById('teacher-photo-preview');
  const usernameVal = document.getElementById('teacher-user').value.trim() || ('user_' + Date.now());
  const passVal = document.getElementById('teacher-password') ? document.getElementById('teacher-password').value.trim() : '1111';

  const payload = {
    name: teacherName,
    gender: document.getElementById('teacher-gender').value,
    specialty: document.getElementById('teacher-specialty').value.trim(),
    subject: document.getElementById('teacher-subject').value.trim(),
    lessons_count: parseInt(toEnDigits(document.getElementById('teacher-lessons').value)) || 0,
    degree: document.getElementById('teacher-degree').value.trim(),
    username: usernameVal,
    stage_section: getSelectedStagesAndSections(),
    photo_url: preview ? preview.src : AVATAR_BOY
  };

  const teacherPasswords = JSON.parse(localStorage.getItem('teacher_passwords') || '{}');
  teacherPasswords[usernameVal] = passVal || '1111';
  localStorage.setItem('teacher_passwords', JSON.stringify(teacherPasswords));

  let localTeacher = null;
  if (id) {
    const idx = allTeachers.findIndex(function(t) { return t.id == id; });
    if (idx !== -1) {
      allTeachers[idx] = Object.assign({}, allTeachers[idx], payload);
      localTeacher = allTeachers[idx];
    }
  } else {
    localTeacher = Object.assign({ id: Date.now() }, payload);
    allTeachers.unshift(localTeacher);
  }
  saveToLocalFallback();
  renderAllViews();
  resetTeacherForm();

  if (supabaseClient) {
    try {
      if (id) {
        const { error } = await supabaseClient.from(TEACHERS_TABLE).update(payload).eq('id', id);
        if (error) {
          showStatusBanner('💾 تم حفظ المدرس محلياً. (ملاحظة Supabase: ' + error.message + ')', true);
        } else {
          showStatusBanner('✅ تم حفظ وتحديث بيانات المدرس (' + teacherName + ') في السحابة.', false);
        }
      } else {
        const { data, error } = await supabaseClient.from(TEACHERS_TABLE).insert([payload]).select();
        if (error) {
          showStatusBanner('💾 تم حفظ المدرس محلياً. (ملاحظة Supabase: ' + error.message + ')', true);
        } else if (data && data[0] && localTeacher) {
          localTeacher.id = data[0].id;
          saveToLocalFallback();
          renderAllViews();
          showStatusBanner('✅ تم حفظ قيد المدرس (' + teacherName + ') في السحابة بنجاح.', false);
        }
      }
    } catch (e) {
      showStatusBanner('💾 تم حفظ المدرس محلياً بنجاح.', true);
    }
  } else {
    showStatusBanner('💾 تم حفظ قيد المدرس (' + teacherName + ') في ذاكرة المتصفح بنجاح.', false);
  }
}

function editTeacher(id) {
  const t = allTeachers.find(function(x) { return x.id == id; });
  if (!t) return;
  const teacherPasswords = JSON.parse(localStorage.getItem('teacher_passwords') || '{}');

  document.getElementById('teacher-id').value = t.id;
  document.getElementById('teacher-name').value = t.name;
  document.getElementById('teacher-gender').value = t.gender || 'ذكر';
  document.getElementById('teacher-specialty').value = t.specialty || '';
  document.getElementById('teacher-subject').value = t.subject || '';
  document.getElementById('teacher-lessons').value = toEnDigits(t.lessons_count || 0);
  document.getElementById('teacher-degree').value = t.degree || '';
  document.getElementById('teacher-user').value = t.username || '';
  if (document.getElementById('teacher-password')) document.getElementById('teacher-password').value = teacherPasswords[t.username] || '1111';
  setCheckboxesFromSavedText(t.stage_section);

  const preview = document.getElementById('teacher-photo-preview');
  const hasCustom = t.photo_url && !t.photo_url.startsWith('data:image/svg+xml');
  preview.src = hasCustom ? t.photo_url : (t.gender === 'أنثى' ? AVATAR_GIRL : AVATAR_BOY);
  preview.dataset.customImage = hasCustom ? "true" : "";
}

function resetTeacherForm() {
  document.getElementById('teacher-id').value = '';
  document.getElementById('teacher-name').value = '';
  document.getElementById('teacher-specialty').value = '';
  document.getElementById('teacher-subject').value = '';
  document.getElementById('teacher-lessons').value = '18';
  document.getElementById('teacher-user').value = '';
  if (document.getElementById('teacher-password')) document.getElementById('teacher-password').value = '';
  document.getElementById('teacher-photo-file').value = '';
  setCheckboxesFromSavedText('');
  const preview = document.getElementById('teacher-photo-preview');
  delete preview.dataset.customImage;
  updateDefaultAvatar('teacher');
  document.getElementById('teacher-name').focus();
}

async function deleteTeacher(id) {
  const t = allTeachers.find(function(x) { return x.id == id; });
  if (!t || !confirm('⚠️ هل أنت متأكد من حذف قيد المدرس (' + t.name + ')؟')) return;

  allTeachers = allTeachers.filter(function(x) { return x.id != id; });
  saveToLocalFallback();
  renderAllViews();

  if (supabaseClient) {
    await supabaseClient.from(TEACHERS_TABLE).delete().eq('id', id);
  }
}

function renderTeachersList() {
  const searchEl = document.getElementById('search-teacher-input');
  const q = searchEl ? searchEl.value.trim() : '';
  const container = document.getElementById('teachers-cards-container');
  if (!container) return;
  container.innerHTML = '';
  const isSupervisorOnly = currentSession.role === 'supervisor';

  allTeachers.filter(function(t) {
    if (!((t.name || '').includes(q) || (t.subject || '').includes(q))) return false;
    if (isSupervisorOnly && currentSession.subjectFilter) return (t.subject || '').includes(currentSession.subjectFilter);
    return true;
  }).forEach(function(t) {
    const hasCustom = t.photo_url && !t.photo_url.startsWith('data:image/svg+xml');
    const avatar = hasCustom ? t.photo_url : (t.gender === 'أنثى' ? AVATAR_GIRL : AVATAR_BOY);
    const actionsHtml = isSupervisorOnly ? '' : '<div style="display:flex; gap:6px; margin-top:auto;"><button type="button" class="btn btn-blue" style="flex:1; justify-content:center;" onclick="editTeacher(' + t.id + ')">تعديل</button><button type="button" class="btn btn-danger" style="flex:1; justify-content:center;" onclick="deleteTeacher(' + t.id + ')">حذف</button></div>';
    container.innerHTML += '<div class="teacher-card"><div style="display:flex; align-items:center; gap:10px;"><img src="' + avatar + '" style="width:55px; height:55px; border-radius:8px; object-fit:cover;"><div><h4>' + t.name + '</h4><small style="color:#64748b;">' + (t.degree || '') + '</small></div></div><p style="font-size:13px;"><strong>الاختصاص:</strong> ' + (t.specialty || '-') + '</p><p style="font-size:13px;"><strong>المادة:</strong> ' + (t.subject || '-') + '</p><p style="font-size:13px;"><strong>الحصص:</strong> ' + toEnDigits(t.lessons_count) + ' حصة</p><p style="font-size:13px; color:#1d4ed8;"><strong>المراحل والشعب:</strong> ' + t.stage_section + '</p>' + actionsHtml + '</div>';
  });
}

function filterTeachersList() { renderTeachersList(); }
// ========================================================
// 8 - 13. المواد + الجداول + حقل المدرس + المدير + الإشراف + النتائج + الضبط
// ========================================================
function populateDropdowns() {
  const teacherSelect = document.getElementById('new-subject-teacher');
  if (teacherSelect) {
    teacherSelect.innerHTML = allTeachers.map(function(t) {
      return '<option value="' + t.username + '">' + t.name + ' (' + (t.subject || '') + ')</option>';
    }).join('');
  }

  const tfRoleSelect = document.getElementById('tf-viewer-role');
  if (tfRoleSelect) {
    const prev = tfRoleSelect.value || 'admin';
    tfRoleSelect.innerHTML = '<option value="admin">مدير المدرسة / الآدمن (صلاحية كاملة)</option>' +
      allTeachers.map(function(t) {
        return '<option value="' + t.username + '">المدرس: ' + t.name + ' (' + (t.subject || '') + ')</option>';
      }).join('');
    tfRoleSelect.value = currentSession.role === 'teacher' ? currentSession.userId : prev;
  }

  const uniqueSubNames = Array.from(new Set(allSubjects.map(function(s) { return s.subject_name; })));
  const subList = uniqueSubNames.length > 0 ? uniqueSubNames : ['التربية الإسلامية', 'اللغة العربية', 'اللغة الإنكليزية', 'الاجتماعيات', 'الرياضيات', 'الأحياء', 'الكيمياء', 'الفيزياء'];
  ['tf-selected-subject', 'principal-auth-subject', 'sup-auth-subject'].forEach(function(selId) {
    const sel = document.getElementById(selId);
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = subList.map(function(n) { return '<option value="' + n + '">' + n + '</option>'; }).join('');
    if (prev && subList.includes(prev)) sel.value = prev;
  });
}

async function addSubject() {
  const name = document.getElementById('new-subject-name').value.trim();
  if (!name) return alert('أدخل اسم المادة الدراسية');
  const newSub = {
    subject_name: name,
    stage_name: document.getElementById('new-subject-stage').value,
    weekly_lessons: parseInt(toEnDigits(document.getElementById('new-subject-weekly-lessons').value)) || 3,
    teacher_username: document.getElementById('new-subject-teacher').value
  };
  allSubjects.push(Object.assign({ id: Date.now() }, newSub));
  saveToLocalFallback();
  renderAllViews();
  document.getElementById('new-subject-name').value = '';
  switchSubjectSubView('subjects-list');

  if (supabaseClient) {
    await supabaseClient.from(SUBJECTS_TABLE).insert([newSub]);
  }
}

async function deleteSubject(id) {
  if (!confirm('حذف المادة؟')) return;
  allSubjects = allSubjects.filter(function(s) { return s.id != id; });
  saveToLocalFallback();
  renderAllViews();
  if (supabaseClient) {
    await supabaseClient.from(SUBJECTS_TABLE).delete().eq('id', id);
  }
}

function renderSubjectsSummary() {
  const tbody = document.getElementById('subjects-summary-tbody');
  const statsBar = document.getElementById('subjects-stats-bar');
  if (!tbody || !statsBar) return;
  statsBar.innerHTML = '<span class="stat-badge" style="background:#1e293b;">إجمالي المواد: ' + toEnDigits(allSubjects.length) + '</span>';
  tbody.innerHTML = allSubjects.map(function(sub) {
    const t = allTeachers.find(function(x) { return x.username === sub.teacher_username; });
    return '<tr><td><strong>' + sub.subject_name + '</strong></td><td>' + sub.stage_name + '</td><td>' + (t ? t.name : '-') + '</td><td>' + toEnDigits(sub.weekly_lessons || 3) + ' حصص</td><td>' + schoolSections.join('، ') + '</td><td class="no-print"><button type="button" class="btn btn-danger" onclick="deleteSubject(' + sub.id + ')">حذف</button></td></tr>';
  }).join('');
}

function addHoliday() {
  const d = document.getElementById('holiday-date').value;
  const n = document.getElementById('holiday-name').value.trim();
  if (!d || !n) return;
  allHolidays.push({ date: d, name: n });
  localStorage.setItem('school_holidays', JSON.stringify(allHolidays));
  renderHolidays();
}

function removeHoliday(idx) {
  allHolidays.splice(idx, 1);
  localStorage.setItem('school_holidays', JSON.stringify(allHolidays));
  renderHolidays();
}

function renderHolidays() {
  const c = document.getElementById('holidays-list-tags');
  if (c) {
    c.innerHTML = allHolidays.map(function(h, i) {
      return '<span style="background:#fef3c7; padding:3px 8px; border-radius:12px; font-size:12px;">' + toEnDigits(h.date) + ' (' + h.name + ') <b style="cursor:pointer;color:red;" onclick="removeHoliday(' + i + ')">×</b></span>';
    }).join('');
  }
}

function generateWeeklySchedule() {
  const targetStage = document.getElementById('sched-stage').value;
  const days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];
  const busy = {};
  schoolStages.forEach(function(stg) {
    const subs = allSubjects.filter(function(s) { return s.stage_name === stg; });
    if (!subs.length) return;
    schoolSections.forEach(function(sec) {
      const grid = Array.from({ length: 5 }, function() { return Array(6).fill(null); });
      let pool = [];
      subs.forEach(function(sub) {
        for (let i = 0; i < (parseInt(sub.weekly_lessons) || 3); i++) pool.push(sub);
      });
      pool.forEach(function(sub) {
        let placed = false;
        for (let d = 0; d < 5 && !placed; d++) {
          for (let p = 0; p < 6; p++) {
            const k = d + '-' + p + '-' + sub.teacher_username;
            if (!grid[d][p] && !busy[k]) {
              const tObj = allTeachers.find(function(t) { return t.username === sub.teacher_username; });
              grid[d][p] = { subject_name: sub.subject_name, teacher_name: tObj ? tObj.name : 'المدرس' };
              busy[k] = true;
              placed = true;
              break;
            }
          }
        }
      });
      masterWeeklySchedule[stg + '-' + sec] = grid;
    });
  });
  localStorage.setItem('school_weekly_schedule', JSON.stringify(masterWeeklySchedule));
  const container = document.getElementById('weekly-schedules-multi-container');
  container.innerHTML = schoolSections.map(function(sec) {
    const grid = masterWeeklySchedule[targetStage + '-' + sec];
    if (!grid) return '';
    const rows = days.map(function(day, dIdx) {
      return '<tr><td><strong>' + day + '</strong></td>' + grid[dIdx].map(function(c) {
        return c ? '<td><strong>' + c.subject_name + '</strong><br><small>' + c.teacher_name + '</small></td>' : '<td>-</td>';
      }).join('') + '</tr>';
    }).join('');
    return '<div class="card-box"><h3>📋 جدول ' + targetStage + ' — شعبة (' + sec + ')</h3><table><thead><tr><th>اليوم</th><th>1</th><th>2</th><th>3</th><th>4</th><th>5</th><th>6</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }).join('');
  switchSubjectSubView('weekly-schedule');
}

function generateExamSchedule() {
  const stage = document.getElementById('exam-stage').value;
  const startStr = document.getElementById('exam-start-date').value;
  if (!startStr) return alert('حدد تاريخ البدء');
  const subs = allSubjects.filter(function(s) { return s.stage_name === stage; });
  const days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  let cur = new Date(startStr);
  document.getElementById('exam-schedule-tbody').innerHTML = subs.map(function(sub, idx) {
    while (cur.getDay() === 5 || cur.getDay() === 6 || allHolidays.some(function(h) { return h.date === cur.toISOString().split('T')[0]; })) {
      cur.setDate(cur.getDate() + 1);
    }
    const row = '<tr><td>' + toEnDigits(idx + 1) + '</td><td>' + days[cur.getDay()] + '</td><td dir="ltr">' + toEnDigits(cur.toISOString().split('T')[0]) + '</td><td><strong>' + sub.subject_name + '</strong></td><td>' + stage + '</td><td>8:30 صباحاً</td></tr>';
    cur.setDate(cur.getDate() + 1);
    return row;
  }).join('');
  switchSubjectSubView('exam-schedule');
}

function getSubjectGovernanceState(subjectName) {
  const now = Date.now();
  const gov = gradeGovernance[subjectName] || { firstEntryAt: now, teacherPermitUntil: null, certifiedByPrincipal: false, supervisorPermitUntil: null };
  if (currentSession.role === 'admin') return { canEdit: true, reason: 'وضع الآدمن: صلاحية مفتوحة', statusLabel: 'مفتوح للآدمن', gov: gov };
  if (gov.certifiedByPrincipal) {
    if (gov.supervisorPermitUntil && now < gov.supervisorPermitUntil && gov.teacherPermitUntil && now < gov.teacherPermitUntil) {
      return { canEdit: true, reason: '🔓 مفتوح بتفويض مشترك من المشرف والمدير', statusLabel: 'مفوض للمدرس', gov: gov };
    }
    return { canEdit: false, reason: '🔒 الدرجات مرحّلة ومعتمدة رسمياً.', statusLabel: 'مرحّل ومقفل', gov: gov };
  }
  if (gov.teacherPermitUntil && now < gov.teacherPermitUntil) return { canEdit: true, reason: '🔓 مفتوح بتفويض المدير (3 أيام)', statusLabel: 'مفوض من المدير', gov: gov };
  if (now - (gov.firstEntryAt || now) <= 30 * 86400000) return { canEdit: true, reason: '✅ ضمن المهلة الرسمية للمدرس (30 يوماً)', statusLabel: 'نشط للمدرس', gov: gov };
  return { canEdit: false, reason: '🔒 انتهت مهلة الشهر وانتقلت للمدير.', statusLabel: 'مقفل لدى المدير', gov: gov };
}

function saveGovernanceState() {
  localStorage.setItem('grade_governance', JSON.stringify(gradeGovernance));
  renderPrincipalDashboard();
  renderTeacherField();
  renderResultsTab();
}

function handleTfRoleChange() { renderTeacherField(); }

function getActiveSubjectForTeacherField() {
  if (currentSession.role === 'teacher' && currentSession.subjectFilter) return currentSession.subjectFilter;
  const sel = document.getElementById('tf-selected-subject');
  return sel && sel.value ? sel.value : 'الاجتماعيات';
}

function handleGradeKeyNav(e, el) {
  if (e.key === 'Enter') {
    e.preventDefault();
    const list = Array.from(document.querySelectorAll('#tf-gradebook-container .grade-mini-input:not([disabled])'));
    const idx = list.indexOf(el);
    if (idx !== -1 && list[idx + 1]) {
      list[idx + 1].focus();
      list[idx + 1].select();
    }
  }
}

async function updateStudentBehavior(studentId, newBehavior) {
  const st = allStudents.find(function(s) { return s.id == studentId; });
  if (!st) return;
  st.behavior = newBehavior;
  saveToLocalFallback();
  renderStudentsTable();
  if (supabaseClient) await supabaseClient.from(STUDENTS_TABLE).update({ behavior: newBehavior }).eq('id', studentId);
}

async function updateIraqiGradeField(studentId, subjectName, fieldKey, val, inputEl) {
  const govState = getSubjectGovernanceState(subjectName);
  if (!govState.canEdit) return alert(govState.reason);
  if (!gradeGovernance[subjectName]) {
    gradeGovernance[subjectName] = { firstEntryAt: Date.now() };
    localStorage.setItem('grade_governance', JSON.stringify(gradeGovernance));
  }

  const st = allStudents.find(function(s) { return s.id == studentId; });
  if (!st) return;
  if (!st.detailed_grades) st.detailed_grades = {};
  if (!st.detailed_grades[subjectName]) st.detailed_grades[subjectName] = {};

  const cleanVal = toEnDigits(val);
  st.detailed_grades[subjectName][fieldKey] = cleanVal === '' ? '' : Number(cleanVal);
  const calc = computeIraqiSubjectRecord(st.detailed_grades[subjectName]);
  st.grades = Object.assign({}, st.grades || {}, { [subjectName]: Number(toEnDigits(calc.effective_grade)) });

  saveToLocalFallback();
  renderStudentsTable();
  renderPrincipalDashboard();
  renderResultsTab();

  if (supabaseClient) {
    supabaseClient.from(STUDENTS_TABLE).update({ detailed_grades: st.detailed_grades, grades: st.grades }).eq('id', studentId).then(function() {});
  }
}

async function updateDailyAttendanceRecord(studentId, dateStr, statusVal, noteVal) {
  const st = allStudents.find(function(s) { return s.id == studentId; });
  if (!st) return;
  if (!st.attendance_log) st.attendance_log = {};
  const ex = st.attendance_log[dateStr] || { status: 'حاضر', note: '' };
  st.attendance_log[dateStr] = { status: statusVal !== null ? statusVal : ex.status, note: noteVal !== null ? noteVal : ex.note };
  saveToLocalFallback();
  if (supabaseClient) await supabaseClient.from(STUDENTS_TABLE).update({ attendance_log: st.attendance_log }).eq('id', studentId);
}

function renderTeacherField() {
  const stageFilter = document.getElementById('tf-stage-filter') ? document.getElementById('tf-stage-filter').value : 'all';
  const sectionFilter = document.getElementById('tf-section-filter') ? document.getElementById('tf-section-filter').value : 'all';
  const searchQuery = document.getElementById('tf-student-search') ? document.getElementById('tf-student-search').value.trim() : '';
  const activeSubject = getActiveSubjectForTeacherField();
  const selectedDate = document.getElementById('tf-attendance-date') ? document.getElementById('tf-attendance-date').value : new Date().toISOString().split('T')[0];

  const govState = getSubjectGovernanceState(activeSubject);
  const lockBanner = document.getElementById('tf-lock-status-banner');
  if (lockBanner) {
    lockBanner.className = govState.canEdit ? 'unlock-banner' : 'lock-banner';
    lockBanner.innerText = govState.reason;
  }

  const resultStudents = allStudents.filter(function(st) {
    return (stageFilter === 'all' || st.stage === stageFilter) && (sectionFilter === 'all' || st.section === sectionFilter) && (!searchQuery || st.full_name.includes(searchQuery));
  });

  const miniTbody = document.getElementById('tf-mini-students-tbody');
  if (miniTbody) miniTbody.innerHTML = resultStudents.map(function(st) { return '<tr><td>' + st.full_name + '</td><td>' + st.stage + ' - ' + st.section + '</td></tr>'; }).join('');

  const headerInfo = document.getElementById('tf-header-info');
  if (headerInfo) headerInfo.innerHTML = '<span class="stat-badge" style="background:#1e293b;">سجل مادة (' + activeSubject + ') — (' + toEnDigits(resultStudents.length) + ' طالب)</span>';

  const gbContainer = document.getElementById('tf-gradebook-container');
  const rubric = getRubricForSubject(activeSubject);
  const rubricHeaders = rubric.map(function(i) { return '<th>' + i.label + '<br>' + toEnDigits(i.max) + '</th>'; }).join('');
  const lockAttr = govState.canEdit ? '' : 'disabled';

  if (gbContainer) {
    const rows = resultStudents.map(function(st, idx) {
      const rec = (st.detailed_grades && st.detailed_grades[activeSubject]) ? st.detailed_grades[activeSubject] : {};
      const calc = computeIraqiSubjectRecord(rec);
      const inp = function(k, m, w) {
        return '<td><input type="number" dir="ltr" min="0" max="' + m + '" value="' + (rec[k] !== undefined ? toEnDigits(rec[k]) : '') + '" ' + lockAttr + ' class="grade-mini-input" style="width:' + (w || 42) + 'px !important;" onkeydown="handleGradeKeyNav(event, this)" oninput="updateIraqiGradeField(' + st.id + ', \'' + activeSubject + '\', \'' + k + '\', this.value, this)"></td>';
      };
      const ikmalEnabled = govState.canEdit && calc.needs_ikmal;
      const ikmalCell = '<td><input type="number" dir="ltr" min="0" max="100" value="' + (calc.needs_ikmal && rec.ikmal_exam !== undefined ? toEnDigits(rec.ikmal_exam) : '') + '" class="grade-mini-input" style="width:50px !important; background:' + (ikmalEnabled ? '#fff' : '#e2e8f0') + ';" ' + (ikmalEnabled ? '' : 'disabled') + ' oninput="updateIraqiGradeField(' + st.id + ', \'' + activeSubject + '\', \'ikmal_exam\', this.value, this)"></td>';
      return '<tr><td>' + toEnDigits(idx + 1) + '</td><td style="text-align:right; font-weight:bold;">' + st.full_name + '</td>' + inp('m1_c1', rubric[0].max) + inp('m1_ext', rubric[1].max) + inp('m1_beh', rubric[2].max) + '<td class="calc-cell">' + toEnDigits(calc.m1_act_sum) + '</td>' + inp('m1_writ', 100) + '<td class="final-month-cell">' + toEnDigits(calc.m1_final) + '</td>' + inp('m2_c1', rubric[0].max) + inp('m2_ext', rubric[1].max) + inp('m2_beh', rubric[2].max) + '<td class="calc-cell">' + toEnDigits(calc.m2_act_sum) + '</td>' + inp('m2_writ', 100) + '<td class="final-month-cell">' + toEnDigits(calc.m2_final) + '</td><td class="calc-cell">' + toEnDigits(calc.term1_avg) + '</td>' + inp('midyear', 100, 50) + inp('t2_m1_c1', rubric[0].max) + inp('t2_m1_ext', rubric[1].max) + inp('t2_m1_beh', rubric[2].max) + '<td class="calc-cell">' + toEnDigits(calc.t2_m1_act_sum) + '</td>' + inp('t2_m1_writ', 100) + '<td class="final-month-cell">' + toEnDigits(calc.t2_m1_final) + '</td>' + inp('t2_m2_c1', rubric[0].max) + inp('t2_m2_ext', rubric[1].max) + inp('t2_m2_beh', rubric[2].max) + '<td class="calc-cell">' + toEnDigits(calc.t2_m2_act_sum) + '</td>' + inp('t2_m2_writ', 100) + '<td class="final-month-cell">' + toEnDigits(calc.t2_m2_final) + '</td><td class="calc-cell">' + toEnDigits(calc.term2_avg) + '</td><td class="final-month-cell">' + toEnDigits(calc.saee) + '</td>' + inp('final_exam', 100, 50) + '<td class="calc-cell">' + toEnDigits(calc.total_sum) + '</td><td class="calc-cell">' + toEnDigits(calc.final_grade) + '</td>' + ikmalCell + '<td class="final-month-cell">' + (calc.needs_ikmal ? (toEnDigits(calc.after_ikmal) || '-') : '-') + '</td></tr>';
    }).join('');
    gbContainer.innerHTML = '<table class="iraqi-table" style="min-width:1850px;"><thead><tr><th rowspan="3">ت</th><th rowspan="3">اسم الطالب</th><th colspan="13">الفصل الأول</th><th rowspan="3">نصف السنة</th><th colspan="13">الفصل الثاني</th><th colspan="6">النتائج الختامية</th></tr><tr><th colspan="6">الشهر 1</th><th colspan="6">الشهر 2</th><th rowspan="2">معدل ف1</th><th colspan="6">الشهر 1</th><th colspan="6">الشهر 2</th><th rowspan="2">معدل ف2</th><th rowspan="2">السعي</th><th rowspan="2">أخير السنة</th><th rowspan="2">المجموع</th><th rowspan="2">النهائية</th><th rowspan="2">الإكمال</th><th rowspan="2">بعد الإكمال</th></tr><tr>' + rubricHeaders + '<th>المجموع</th><th>التحريري</th><th>النهائية</th>' + rubricHeaders + '<th>المجموع</th><th>التحريري</th><th>النهائية</th>' + rubricHeaders + '<th>المجموع</th><th>التحريري</th><th>النهائية</th>' + rubricHeaders + '<th>المجموع</th><th>التحريري</th><th>النهائية</th></tr></thead><tbody>' + rows + '</tbody></table>';
  }

  const resultsTbody = document.getElementById('tf-results-tbody');
  if (resultsTbody) {
    const behaviors = ['لم يُقيّم بعد', 'ممتاز', 'جيد جداً', 'جيد', 'وسط', 'مقبول', 'سيء', 'أخرى'];
    resultsTbody.innerHTML = resultStudents.map(function(st) {
      const avatar = (st.photo_url && !st.photo_url.startsWith('data:image/svg+xml')) ? st.photo_url : (st.gender === 'أنثى' ? AVATAR_GIRL : AVATAR_BOY);
      const val = (st.grades && st.grades[activeSubject] !== undefined) ? toEnDigits(st.grades[activeSubject]) : '-';
      const opts = behaviors.map(function(b) { return '<option value="' + b + '" ' + ((st.behavior || 'لم يُقيّم بعد') === b ? 'selected' : '') + '>' + b + '</option>'; }).join('');
      return '<tr><td><img src="' + avatar + '" style="width:36px;height:36px;border-radius:50%;"></td><td>' + st.full_name + '</td><td>' + st.stage + '</td><td>' + st.section + '</td><td><strong>' + val + '</strong></td><td><select onchange="updateStudentBehavior(' + st.id + ', this.value)">' + opts + '</select></td></tr>';
    }).join('');
  }

  const attTbody = document.getElementById('tf-attendance-tbody');
  if (attTbody) {
    attTbody.innerHTML = resultStudents.map(function(st) {
      const log = (st.attendance_log && st.attendance_log[selectedDate]) ? st.attendance_log[selectedDate] : { status: 'حاضر', note: '' };
      return '<tr><td>' + st.full_name + '</td><td>' + st.stage + ' - ' + st.section + '</td><td dir="ltr">' + toEnDigits(selectedDate) + '</td><td><select onchange="updateDailyAttendanceRecord(' + st.id + ', \'' + selectedDate + '\', this.value, null)"><option value="حاضر" ' + (log.status === 'حاضر' ? 'selected' : '') + '>✅ حاضر</option><option value="غائب" ' + (log.status === 'غائب' ? 'selected' : '') + '>❌ غائب</option><option value="مجاز" ' + (log.status === 'مجاز' ? 'selected' : '') + '>📝 مجاز</option></select></td><td><input type="text" value="' + (log.note || '') + '" onchange="updateDailyAttendanceRecord(' + st.id + ', \'' + selectedDate + '\', null, this.value)"></td></tr>';
    }).join('');
  }
}

function updateStaffAttendance(tId, dt, stVal, ntVal) {
  if (!staffAttendanceLog[dt]) staffAttendanceLog[dt] = {};
  const ex = staffAttendanceLog[dt][tId] || { status: 'حاضر', note: '' };
  staffAttendanceLog[dt][tId] = { status: stVal !== null ? stVal : ex.status, note: ntVal !== null ? ntVal : ex.note };
  localStorage.setItem('staff_attendance_log', JSON.stringify(staffAttendanceLog));
}

function grantTeacherModificationPermit() {
  const sub = document.getElementById('principal-auth-subject').value;
  if (!sub) return;
  const now = Date.now(), gov = gradeGovernance[sub] || { firstEntryAt: now };
  if (gov.certifiedByPrincipal && (!gov.supervisorPermitUntil || now >= gov.supervisorPermitUntil)) return alert('⛔ المادة مرحّلة، يلزم موافقة المشرف أولاً.');
  gov.teacherPermitUntil = now + (gov.certifiedByPrincipal ? 86400000 : 3 * 86400000);
  gradeGovernance[sub] = gov;
  saveGovernanceState();
  alert('✅ تم منح التصريح بنجاح.');
}

function principalCertifyAndPublishResults() {
  const sub = document.getElementById('principal-auth-subject').value;
  if (!sub || !confirm('مصادقة وترحيل درجات مادة (' + sub + ')؟')) return;
  gradeGovernance[sub] = Object.assign({}, gradeGovernance[sub] || { firstEntryAt: Date.now() }, { certifiedByPrincipal: true, teacherPermitUntil: null, supervisorPermitUntil: null });
  saveGovernanceState();
  alert('✅ تم الترحيل بنجاح.');
}

function renderPrincipalDashboard() {
  const stg = document.getElementById('prin-stage-filter') ? document.getElementById('prin-stage-filter').value : 'all';
  const sec = document.getElementById('prin-section-filter') ? document.getElementById('prin-section-filter').value : 'all';
  const q = document.getElementById('prin-student-search') ? toEnDigits(document.getElementById('prin-student-search').value.trim()) : '';
  const dt = document.getElementById('staff-attendance-date') ? document.getElementById('staff-attendance-date').value : new Date().toISOString().split('T')[0];

  const scoped = allStudents.filter(function(s) {
    return (stg === 'all' || s.stage === stg) && (sec === 'all' || s.section === sec) && (!q || s.full_name.includes(q) || toEnDigits(s.reg_number || '').includes(q));
  });
  const auditTbody = document.getElementById('principal-grades-audit-tbody');
  if (auditTbody) {
    auditTbody.innerHTML = scoped.map(function(st) {
      const entries = Object.entries(st.grades || {});
      const html = entries.map(function(i) { return '<strong>' + i[0] + ':</strong> ' + toEnDigits(i[1]); }).join(' | ') || '-';
      const res = getStudentOverallResult(st);
      return '<tr><td dir="ltr">' + (toEnDigits(st.reg_number) || '-') + '</td><td>' + st.full_name + '</td><td>' + st.stage + ' - ' + st.section + '</td><td>' + html + '</td><td dir="ltr">' + toEnDigits(res.avg) + '%</td><td>' + res.statusText + '</td></tr>';
    }).join('');
  }
  const staffTbody = document.getElementById('staff-attendance-tbody');
  if (staffTbody) {
    staffTbody.innerHTML = allTeachers.map(function(t) {
      const e = (staffAttendanceLog[dt] && staffAttendanceLog[dt][t.id]) ? staffAttendanceLog[dt][t.id] : { status: 'حاضر', note: '' };
      return '<tr><td>' + t.name + '</td><td>' + (t.subject || '-') + '</td><td dir="ltr">' + toEnDigits(dt) + '</td><td><select onchange="updateStaffAttendance(' + t.id + ', \'' + dt + '\', this.value, null)"><option value="حاضر" ' + (e.status === 'حاضر' ? 'selected' : '') + '>حاضر</option><option value="غائب" ' + (e.status === 'غائب' ? 'selected' : '') + '>غائب</option><option value="مجاز" ' + (e.status === 'مجاز' ? 'selected' : '') + '>مجاز</option></select></td><td><input type="text" value="' + (e.note || '') + '" onchange="updateStaffAttendance(' + t.id + ', \'' + dt + '\', null, this.value)"></td></tr>';
    }).join('');
  }
  const govTbody = document.getElementById('governance-status-tbody');
  if (govTbody) {
    const subNames = Array.from(new Set(allSubjects.map(function(s) { return s.subject_name; })));
    govTbody.innerHTML = subNames.map(function(sub) {
      const st = getSubjectGovernanceState(sub);
      return '<tr><td><strong>' + sub + '</strong></td><td>' + st.statusLabel + '</td><td>' + (st.gov.certifiedByPrincipal ? '✅ مرحّل ومعتمد' : '⏳ قيد الإدخال') + '</td><td dir="ltr">' + (st.gov.teacherPermitUntil ? new Date(st.gov.teacherPermitUntil).toLocaleDateString('ar-IQ') : '-') + '</td></tr>';
    }).join('');
  }
}

function toggleSupervisorSubjectInput() {
  document.getElementById('sup-subject-box').style.display = document.getElementById('sup-type').value === 'اختصاص مادة' ? 'block' : 'none';
}

function saveSupervisorVisit() {
  const name = document.getElementById('sup-name').value.trim();
  const date = document.getElementById('sup-visit-date').value;
  if (!name || !date) return alert('أدخل اسم المشرف والتاريخ');
  supervisorVisits.unshift({ id: Date.now(), name: name, type: document.getElementById('sup-type').value, subject: document.getElementById('sup-subject').value.trim() || 'كافة المواد', date: date, notes: document.getElementById('sup-notes').value.trim() });
  localStorage.setItem('supervisor_visits', JSON.stringify(supervisorVisits));
  renderSupervisorDashboard();
}

function deleteSupervisorVisit(id) {
  supervisorVisits = supervisorVisits.filter(function(v) { return v.id != id; });
  localStorage.setItem('supervisor_visits', JSON.stringify(supervisorVisits));
  renderSupervisorDashboard();
}

function supervisorGrantPrincipalPermit() {
  const sub = document.getElementById('sup-auth-subject').value;
  if (!sub) return;
  gradeGovernance[sub] = Object.assign({}, gradeGovernance[sub] || { firstEntryAt: Date.now() }, { certifiedByPrincipal: true, supervisorPermitUntil: Date.now() + 3 * 86400000 });
  saveGovernanceState();
  alert('🔑 تم تفويض المدير (3 أيام).');
}

function renderSupervisorDashboard() {
  const tbody = document.getElementById('supervisor-visits-tbody');
  if (tbody) {
    tbody.innerHTML = supervisorVisits.map(function(v) {
      return '<tr><td>' + v.name + '</td><td>' + v.type + ' (' + v.subject + ')</td><td dir="ltr">' + toEnDigits(v.date) + '</td><td>1</td><td>' + (v.notes || '-') + '</td><td class="no-print"><button type="button" class="btn btn-danger" onclick="deleteSupervisorVisit(' + v.id + ')">حذف</button></td></tr>';
    }).join('');
  }
  const tBody = document.getElementById('supervisor-teachers-tbody');
  if (tBody) {
    tBody.innerHTML = allTeachers.map(function(t) {
      return '<tr><td>' + t.name + '</td><td>' + (t.degree || '-') + '</td><td>' + (t.specialty || '-') + '</td><td>' + (t.subject || '-') + '</td><td>' + toEnDigits(t.lessons_count) + '</td><td>' + t.stage_section + '</td></tr>';
    }).join('');
  }
}

function renderResultsTab() {
  const q = document.getElementById('res-search-name') ? toEnDigits(document.getElementById('res-search-name').value.trim()) : '';
  const stg = document.getElementById('res-stage-filter') ? document.getElementById('res-stage-filter').value : 'all';
  const sec = document.getElementById('res-section-filter') ? document.getElementById('res-section-filter').value : 'all';
  const statusF = document.getElementById('res-status-filter') ? document.getElementById('res-status-filter').value : 'all';
  const tbody = document.getElementById('final-results-tbody');
  if (!tbody) return;

  let p = 0, ik = 0, f = 0;
  const filtered = allStudents.filter(function(st) {
    if (!(!q || st.full_name.includes(q) || toEnDigits(st.reg_number || '').includes(q))) return false;
    if (!(stg === 'all' || st.stage === stg) || !(sec === 'all' || st.section === sec)) return false;
    const res = getStudentOverallResult(st);
    if (res.statusText.startsWith('ناجح')) p++;
    else if (res.statusText.startsWith('مكمل')) ik++;
    else if (res.statusText.startsWith('راسب')) f++;
    if (statusF !== 'all' && !res.statusText.startsWith(statusF)) return false;
    return true;
  });

  const sumBox = document.getElementById('results-summary-content');
  if (sumBox) {
    sumBox.innerHTML = '<div>الإجمالي: <strong>' + toEnDigits(filtered.length) + '</strong> | ناجح: <strong style="color:green;">' + toEnDigits(p) + '</strong> | مكمل: <strong style="color:orange;">' + toEnDigits(ik) + '</strong> | راسب: <strong style="color:red;">' + toEnDigits(f) + '</strong></div>';
  }

  tbody.innerHTML = filtered.map(function(st) {
    const res = getStudentOverallResult(st);
    return '<tr><td dir="ltr">' + (toEnDigits(st.reg_number) || '-') + '</td><td><strong>' + st.full_name + '</strong></td><td>' + st.stage + ' - ' + st.section + '</td><td dir="ltr">' + toEnDigits(res.total) + '</td><td dir="ltr">' + toEnDigits(res.avg) + '%</td><td style="color:' + res.badgeColor + '; font-weight:bold;">' + res.statusText + '</td><td class="no-print"><button type="button" class="btn btn-primary" onclick="openOfficialReportCard(' + st.id + ')">🪪 البطاقة الرسمية</button></td></tr>';
  }).join('');
}

function openOfficialReportCard(studentId) {
  const st = allStudents.find(function(s) { return s.id == studentId; });
  if (!st) return;
  const schoolName = (document.getElementById('school-name-display').innerText || '').replace('🏫 ', '').trim();
  const principalName = localStorage.getItem('principal_name') || 'مدير المدرسة';
  const subs = Array.from(new Set([...allSubjects.filter(function(s) { return s.stage_name === st.stage; }).map(function(s) { return s.subject_name; }), ...Object.keys(st.grades || {})]));
  if (!subs.length) subs.push('التربية الإسلامية', 'اللغة العربية', 'الرياضيات', 'الفيزياء');

  let total = 0, failed = [];
  const rows = subs.map(function(sub) {
    const rec = (st.detailed_grades && st.detailed_grades[sub]) ? st.detailed_grades[sub] : {};
    const calc = computeIraqiSubjectRecord(rec);
    const d1 = calc.final_grade || (st.grades && st.grades[sub] ? Number(toEnDigits(st.grades[sub])) : 0);
    if (d1 > 0) total += d1;
    if (d1 > 0 && d1 < 50) failed.push(sub);
    return '<tr><td>' + sub + '</td><td dir="ltr">' + (calc.term1_avg || '-') + '</td><td dir="ltr">' + (calc.midyear || '-') + '</td><td dir="ltr">' + (calc.term2_avg || '-') + '</td><td dir="ltr">' + (calc.saee || '-') + '</td><td dir="ltr">' + (calc.final_exam || '-') + '</td><td dir="ltr"><strong>' + (d1 || '-') + '</strong></td><td dir="ltr">' + (calc.needs_ikmal ? (calc.ikmal_exam || '-') : '-') + '</td><td dir="ltr">' + (calc.needs_ikmal && calc.after_ikmal ? calc.after_ikmal : '-') + '</td></tr>';
  }).join('');

  const resHtml = failed.length === 0
    ? '<div style="margin-top:10px; text-align:center; font-weight:bold; color:green;">النتيجة النهائية: ناجح (الدور الأول)</div>'
    : '<div style="margin-top:10px; text-align:center; font-weight:bold; color:orange;">نتيجة الدور الأول: مكمل بـ (' + failed.join('، ') + ')</div>';

  const container = document.getElementById('official-report-card-container');
  document.getElementById('results-list-wrapper').style.display = 'none';
  container.style.display = 'block';
  container.innerHTML = '<div class="no-print" style="margin-bottom:10px;"><button type="button" class="btn btn-dark" onclick="closeOfficialReportCard()">🔙 عودة</button> <button type="button" class="btn btn-primary" onclick="window.print()">🖨️ طباعة</button></div><div class="iraqi-card"><h2 style="text-align:center;">بطاقة الدرجات النهائية — ' + schoolName + '</h2><p><strong>الطالب:</strong> ' + st.full_name + ' | <strong>الصف:</strong> ' + st.stage + ' (' + st.section + ') | <strong>رقم القيد:</strong> ' + (toEnDigits(st.reg_number) || '-') + '</p><table class="iraqi-table" style="width:100%; margin-top:10px;"><thead><tr><th>الدروس</th><th>معدل ف1</th><th>نصف السنة</th><th>معدل ف2</th><th>السعي</th><th>أخير السنة</th><th>النهائية</th><th>الإكمال</th><th>بعد الإكمال</th></tr></thead><tbody>' + rows + '<tr><td><strong>المجموع</strong></td><td colspan="8" dir="ltr"><strong>' + toEnDigits(total) + '</strong></td></tr></tbody></table>' + resHtml + '<p style="margin-top:20px;"><strong>مدير المدرسة:</strong> ' + principalName + '</p></div>';
}

function closeOfficialReportCard() {
  document.getElementById('official-report-card-container').style.display = 'none';
  document.getElementById('results-list-wrapper').style.display = 'block';
}

function handleDirectGalleryPick(input, slotNum) {
  if (input.files && input.files[0]) {
    const reader = new FileReader();
    reader.onload = function(e) {
      portalBranding['img' + slotNum] = e.target.result;
      const prev = document.getElementById('preview-set-img-' + slotNum);
      if (prev) prev.src = e.target.result;
    };
    reader.readAsDataURL(input.files[0]);
  }
}

function renderSettingsTab() {
  const setVal = function(id, v) { const el = document.getElementById(id); if (el) el.value = v || ''; };
  setVal('set-admin-user', authCredentials.adminUser);
  setVal('set-admin-pass', authCredentials.adminPass);
  setVal('set-principal-user', authCredentials.principalUser);
  setVal('set-principal-pass', authCredentials.principalPass);
  setVal('set-supervisor-user', authCredentials.supervisorUser);
  setVal('set-supervisor-pass', authCredentials.supervisorPass);
  setVal('set-ad-title', portalBranding.adTitle);
  setVal('set-ad-text', portalBranding.adText);
  ['1', '2', '3'].forEach(function(n) { const p = document.getElementById('preview-set-img-' + n); if (p) p.src = portalBranding['img' + n] || ''; });

  const linksTbody = document.getElementById('portal-links-tbody');
  if (linksTbody) {
    const base = window.location.origin + window.location.pathname;
    const list = [
      { name: '🏫 بوابة المدرسة', desc: 'المدير والمدرسون', url: base },
      { name: '👨‍👩‍👦 بوابة أولياء الأمور', desc: 'نتائج وحضور الطالب', url: base + '?portal=parent' },
      { name: '📋 بوابة الإشراف', desc: 'المشرفون التربويون', url: base + '?portal=supervisor' },
      { name: '🛡️ بوابة الآدمن السرية', desc: 'مخفية عن العامة', url: base + '?portal=admin' }
    ];
    linksTbody.innerHTML = list.map(function(p) {
      return '<tr><td><strong>' + p.name + '</strong></td><td>' + p.desc + '</td><td dir="ltr">' + p.url + '</td><td><button type="button" class="btn btn-blue" onclick="copyPortalUrl(\'' + p.url + '\')">📋 نسخ</button></td></tr>';
    }).join('');
  }

  const permTbody = document.getElementById('role-permissions-tbody');
  if (permTbody) {
    const tabs = ['students-tab', 'teachers-tab', 'sections-tab', 'subjects-tab', 'teacher-field-tab', 'principal-tab', 'supervisor-tab', 'results-tab'];
    const roles = [{ key: 'principal', label: '👔 المدير' }, { key: 'supervisor', label: '📋 المشرف' }, { key: 'teacher', label: '👨‍🏫 المدرس' }];
    permTbody.innerHTML = roles.map(function(r) {
      const allowed = rolePermissions[r.key] || [];
      return '<tr><td><strong>' + r.label + '</strong></td>' + tabs.map(function(t) { return '<td><input type="checkbox" class="perm-cb" data-role="' + r.key + '" data-tab="' + t + '" ' + (allowed.includes(t) ? 'checked' : '') + '></td>'; }).join('') + '</tr>';
    }).join('');
  }

  const tpTbody = document.getElementById('teachers-passwords-tbody');
  if (tpTbody) {
    const passes = JSON.parse(localStorage.getItem('teacher_passwords') || '{}');
    tpTbody.innerHTML = allTeachers.map(function(t) {
      return '<tr><td>' + t.name + '</td><td>' + (t.subject || '-') + '</td><td dir="ltr">' + t.username + '</td><td><input type="text" dir="ltr" value="' + (passes[t.username] || '1111') + '" onchange="updateSingleTeacherPassword(\'' + t.username + '\', this.value)"></td></tr>';
    }).join('');
  }
}

function copyPortalUrl(url) {
  navigator.clipboard.writeText(url).then(function() { alert('✅ تم نسخ الرابط'); }).catch(function() { prompt('انسخ الرابط:', url); });
}

function saveCredentialsSettings() {
  authCredentials = {
    adminUser: document.getElementById('set-admin-user').value.trim() || 'admin',
    adminPass: document.getElementById('set-admin-pass').value.trim() || 'admin123',
    principalUser: document.getElementById('set-principal-user').value.trim() || 'manager',
    principalPass: document.getElementById('set-principal-pass').value.trim() || '1234',
    supervisorUser: document.getElementById('set-supervisor-user').value.trim() || 'supervisor',
    supervisorPass: document.getElementById('set-supervisor-pass').value.trim() || '5555'
  };
  localStorage.setItem('auth_credentials', JSON.stringify(authCredentials));
  alert('✅ تم حفظ بيانات الدخول');
}

function savePermissionsMatrix() {
  const updated = { principal: [], supervisor: [], teacher: [] };
  document.querySelectorAll('.perm-cb:checked').forEach(function(cb) { updated[cb.dataset.role].push(cb.dataset.tab); });
  rolePermissions = updated;
  localStorage.setItem('role_permissions', JSON.stringify(rolePermissions));
  alert('✅ تم حفظ الصلاحيات');
}

function updateSingleTeacherPassword(u, p) {
  const passes = JSON.parse(localStorage.getItem('teacher_passwords') || '{}');
  passes[u] = p.trim() || '1111';
  localStorage.setItem('teacher_passwords', JSON.stringify(passes));
}

function savePortalBrandingSettings() {
  portalBranding.adTitle = document.getElementById('set-ad-title').value.trim() || portalBranding.adTitle;
  portalBranding.adText = document.getElementById('set-ad-text').value.trim() || portalBranding.adText;
  localStorage.setItem('portal_branding', JSON.stringify(portalBranding));
  applyPortalBrandingUI();
  alert('🎨 تم التحديث بنجاح');
}

function getActiveTableElement() {
  if (currentActiveTab === 'students-tab') return document.getElementById('students-table');
  if (currentActiveTab === 'teachers-tab') return document.getElementById('teachers-cards-container');
  if (currentActiveTab === 'sections-tab') return document.getElementById('audit-table');
  if (currentActiveTab === 'subjects-tab') return document.getElementById('subjects-summary-table');
  if (currentActiveTab === 'teacher-field-tab') return document.getElementById('tf-gradebook-container');
  if (currentActiveTab === 'principal-tab') return document.getElementById('principal-grades-audit-table');
  if (currentActiveTab === 'supervisor-tab') return document.getElementById('supervisor-visits-table');
  return document.getElementById('final-results-table');
}

function exportCurrentTable(format) {
  const el = getActiveTableElement();
  if (!el) return;
  const name = 'كشف_المدرسة_' + new Date().toISOString().split('T')[0];
  if (format === 'excel' && window.XLSX) {
    XLSX.writeFile(XLSX.utils.table_to_book(el, { sheet: 'النتائج' }), name + '.xlsx');
  } else if (format === 'word') {
    const blob = new Blob(['\ufeff<html dir="rtl"><body>' + el.outerHTML + '</body></html>'], { type: 'application/msword' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name + '.doc';
    a.click();
  } else if (format === 'pdf' && window.html2pdf) {
    html2pdf().from(el).save(name + '.pdf');
  }
}

function printTable(includeGrades) {
  if (includeGrades) document.body.classList.remove('hide-grades-print');
  else document.body.classList.add('hide-grades-print');
  window.print();
}

// ========================================================
// 14. تهيئة النظام عند التشغيل
// ========================================================
document.addEventListener('DOMContentLoaded', async function() {
  const savedSchoolName = localStorage.getItem('school_name');
  if (savedSchoolName) {
    const disp = document.getElementById('school-name-display');
    const loginTitle = document.getElementById('login-school-title');
    if (disp) disp.innerText = '🏫 ' + savedSchoolName;
    if (loginTitle) loginTitle.innerText = savedSchoolName;
  }

  const today = new Date().toISOString().split('T')[0];
  ['tf-attendance-date', 'staff-attendance-date', 'sup-visit-date', 'exam-start-date'].forEach(function(id) {
    const el = document.getElementById(id);
    if (el && !el.value) el.value = today;
  });

  updateDefaultAvatar('student');
  updateDefaultAvatar('teacher');
  applyPortalBrandingUI();
  configureIsolatedLoginGate();
  initResizer();

  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
      closeGalleryLightbox();
      if (currentLayoutMode !== 'split') setLayoutMode('split');
    }
  });

  if (window.supabase && window.supabase.createClient) {
    try {
      supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    } catch (e) {
      console.warn('Supabase init error:', e);
    }
  }

  renderAllViews();
  await refreshAllData();
});

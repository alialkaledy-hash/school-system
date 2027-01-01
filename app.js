// ========================================================
// 1. إعدادات الاتصال بـ Supabase وحالة الجلسة والصلاحيات
// ========================================================
const SUPABASE_URL = 'https://supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1qYXFibmdlaHZ4bXZsZHFqYXd1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc2ODMxNDYsImV4cCI6MjExMzI1OTE0Nn0.jURW6EFaStXxs5F8gUtNAs6-XA_NuSWmllTrSshhQ4M';
const STUDENTS_TABLE = 'students';
const TEACHERS_TABLE = 'teachers';
const SUBJECTS_TABLE = 'subjects';

let supabaseClient = null;
let allStudents = [];
let allTeachers = [];
let allSubjects = [];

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

let currentSession = {
  role: 'admin',
  userId: 'admin',
  displayName: '🛡️ الآدمن / الإدارة',
  subjectFilter: null
};

let currentActiveTab = 'students-tab';
let currentLayoutMode = 'split';
let selectedAuditStage = null;
let selectedAuditSection = null;

const DEFAULT_RUBRIC = [
  { key: 'c1', label: 'نشاط صفي', max: 40 },
  { key: 'ext', label: 'نشاط لاصفي', max: 30 },
  { key: 'beh', label: 'سلوك ومواظبة', max: 30 }
];

const AVATAR_BOY = "data:image/svg+xml;charset=utf-8," + encodeURIComponent("<svg xmlns='http://w3.org' viewBox='0 0 100 100'><rect width='100' height='100' fill='#dbeafe'/><circle cx='50' cy='38' r='18' fill='#2563eb'/><path d='M20 88 C20 65, 80 65, 80 88' fill='#2563eb'/></svg>");
const AVATAR_GIRL = "data:image/svg+xml;charset=utf-8," + encodeURIComponent("<svg xmlns='http://w3.org' viewBox='0 0 100 100'><rect width='100' height='100' fill='#fce7f3'/><circle cx='50' cy='38' r='18' fill='#db2777'/><path d='M20 88 C20 65, 80 65, 80 88' fill='#db2777'/></svg>");

// ========================================================
// 2. إدارة البوابات المعزولة والهوية البصرية وواجهة ولي الأمر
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
    if (u !== authCredentials.adminUser || p !== authCredentials.adminPass) {
      return alert('❌ اسم المستخدم أو كلمة مرور الآدمن غير صحيحة');
    }
    currentSession = { role: 'admin', userId: 'admin', displayName: '🛡️ الآدمن (صلاحية كاملة)', subjectFilter: null };
  } else if (role === 'principal') {
    const u = document.getElementById('login-principal-user').value.trim();
    const p = document.getElementById('login-principal-pass').value;
    if (u !== authCredentials.principalUser || p !== authCredentials.principalPass) {
      return alert('❌ اسم المستخدم أو كلمة مرور المدير غير صحيحة');
    }
    currentSession = { role: 'principal', userId: 'principal', displayName: '👔 مدير المدرسة', subjectFilter: null };
  } else if (role === 'supervisor') {
    const u = document.getElementById('login-supervisor-user').value.trim();
    const p = document.getElementById('login-supervisor-pass').value;
    if (u !== authCredentials.supervisorUser || p !== authCredentials.supervisorPass) {
      return alert('❌ اسم المستخدم أو كلمة مرور الإشراف غير صحيحة');
    }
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
      currentSession = {
        role: 'teacher',
        userId: tUser,
        displayName: tObj ? '👨‍🏫 المدرس: ' + tObj.name : '👨‍🏫 المدرس',
        subjectFilter: tObj ? tObj.subject : null
      };
    }
  } else if (role === 'parent') {
    const q = toEnDigits(document.getElementById('login-parent-query').value.trim());
    if (!q) return alert('يرجى إدخال رقم القيد العام أو اسم الطالب');
    const student = allStudents.find(function(s) { return (s.reg_number && toEnDigits(s.reg_number) === q) || s.full_name.includes(q); });
    if (!student) return alert('⚠️ لم يتم العثور على طالب مطابق. تأكد من رقم القيد العام أو الاسم.');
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
  let firstAllowedBtn = null;
  let firstAllowedTab = null;

  navBtns.forEach(function(b) {
    const tab = b.dataset.tab;
    if (tab !== 'settings-tab' && allowedTabs.includes(tab)) {
      b.style.display = 'inline-block';
      if (!firstAllowedBtn) {
        firstAllowedBtn = b;
        firstAllowedTab = tab;
      }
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

  if (firstAllowedTab) {
    switchTab(firstAllowedTab, firstAllowedBtn);
  }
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
  const recordedSubjectNames = Object.keys(st.detailed_grades || {});
  const gradeSubjectNames = Object.keys(st.grades || {});
  const allDisplaySubjects = Array.from(new Set([...stageSubjectNames, ...recordedSubjectNames, ...gradeSubjectNames]));

  if (allDisplaySubjects.length === 0) {
    allDisplaySubjects.push('التربية الإسلامية', 'اللغة العربية', 'اللغة الإنكليزية', 'الاجتماعيات', 'الرياضيات', 'الأحياء', 'الكيمياء', 'الفيزياء', 'الحاسوب');
  }

  let rowsHtml = '';
  let grandTotal = 0;
  let failedD1 = [];
  let failedD2 = [];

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

    rowsHtml += '<tr>' +
      '<td style="font-weight:bold; background:#fef9c3;">' + subName + '</td>' +
      '<td dir="ltr">' + (calc.term1_avg ? toEnDigits(calc.term1_avg) : '-') + '</td>' +
      '<td dir="ltr">' + (calc.midyear ? toEnDigits(calc.midyear) : '-') + '</td>' +
      '<td dir="ltr">' + (calc.term2_avg ? toEnDigits(calc.term2_avg) : '-') + '</td>' +
      '<td dir="ltr" style="font-weight:bold;">' + (calc.saee ? toEnDigits(calc.saee) : '-') + '</td>' +
      '<td dir="ltr">' + (calc.final_exam ? toEnDigits(calc.final_exam) : '-') + '</td>' +
      '<td dir="ltr" style="font-weight:bold; color:#1d4ed8;">' + (finalD1 ? toEnDigits(finalD1) : '-') + '</td>' +
      '<td dir="ltr">' + (calc.needs_ikmal ? (calc.ikmal_exam ? toEnDigits(calc.ikmal_exam) : '-') : '-') + '</td>' +
      '<td dir="ltr" style="font-weight:bold; color:#15803d;">' + (afterIkmal ? toEnDigits(afterIkmal) : '-') + '</td>' +
    '</tr>';
  });

  const isPassedD1 = failedD1.length === 0;
  const d1ResultText = isPassedD1 ? 'ناجح (الدور الأول)' : (failedD1.length <= 2 ? 'مكمل بـ (' + failedD1.join('، ') + ')' : 'راسب');
  const d2ResultText = failedD2.length === 0 ? 'ناجح (الدور الثاني)' : 'راسب';

  const resultSummaryHtml = isPassedD1
    ? '<div style="margin-top:14px; border:1px solid #1e3a8a; padding:10px; border-radius:6px; background:#ffffff; text-align:center;"><strong>النتيجة النهائية:</strong> <span style="color:#16a34a; font-weight:bold; font-size:15px;">' + d1ResultText + '</span></div>'
    : '<div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px; margin-top:14px; border:1px solid #1e3a8a; padding:10px; border-radius:6px; background:#ffffff;">' +
        '<div><strong>نتيجة الدور الأول:</strong> <span style="color:#d97706; font-weight:bold;">' + d1ResultText + '</span></div>' +
        '<div><strong>نتيجة الدور الثاني:</strong> <span style="color:#15803d; font-weight:bold;">' + d2ResultText + '</span></div>' +
      '</div>';

  const attEntries = Object.entries(st.attendance_log || {});
  const absences = attEntries.filter(function(item) { return item[1].status === 'غائب'; });
  const attHtml = attEntries.length === 0
    ? '<p style="color:#64748b;">انتظام كامل — لا توجد أيام غياب مسجلة للطالب.</p>'
    : attEntries.map(function(item) { return '<div style="padding:5px 0; border-bottom:1px dashed #cbd5e1;">📅 <strong>التاريخ (<span dir="ltr">' + toEnDigits(item[0]) + '</span>):</strong> ' + item[1].status + '</div>'; }).join('');

  document.getElementById('parent-portal-content').innerHTML =
    '<div class="iraqi-card">' +
      '<div style="text-align:center; background:#1e3a8a; color:white; padding:8px; border-radius:6px; margin-bottom:12px;">' +
        '<h2 style="margin:0;">بطاقة الدرجات النهائية للعام الدراسي (' + toEnDigits(currentYear - 1) + ' - ' + toEnDigits(currentYear) + ')</h2>' +
      '</div>' +
      '<div class="iraqi-card-header">' +
        '<div>' +
          '<p style="margin:4px 0;"><strong>اسم الطالب:</strong> ' + st.full_name + '</p>' +
          '<p style="margin:4px 0;"><strong>صفه وشعبته:</strong> ' + st.stage + ' — شعبة (' + st.section + ')</p>' +
          '<p style="margin:4px 0;"><strong>رقمه في سجل القيد العام:</strong> <span dir="ltr">' + (toEnDigits(st.reg_number) || 'غير مسجل') + '</span></p>' +
        '</div>' +
        '<div style="text-align:center;"><div style="font-size:28px;">🇮🇶</div><strong style="color:#1e3a8a;">وزارة التربية العراقية</strong></div>' +
        '<div style="text-align:left;"><p style="margin:4px 0;"><strong>حالة الدوام:</strong> ' + (st.status || 'مستمر بالدراسة') + '</p><p style="margin:4px 0;"><strong>إدارة المدرسة:</strong> ' + schoolName + '</p></div>' +
      '</div>' +
      '<table class="iraqi-table" style="width:100%;">' +
        '<thead><tr><th>الدروس</th><th>معدل الفصل الأول</th><th>درجة نصف السنة</th><th>معدل الفصل الثاني</th><th>درجة السعي السنوي</th><th>درجة الامتحان النهائي</th><th>الدرجة النهائية</th><th>درجة الإكمال</th><th>الدرجة النهائية بعد الإكمال</th></tr></thead>' +
        '<tbody>' + rowsHtml + '<tr style="background:#fef08a; font-weight:bold;"><td>المجموع الكلي</td><td colspan="8" dir="ltr" style="font-size:16px; color:#1e3a8a;">' + toEnDigits(grandTotal) + '</td></tr></tbody>' +
      '</table>' +
      resultSummaryHtml +
      '<div style="display:flex; justify-content:space-between; margin-top:20px; padding-top:10px; font-weight:bold;"><span>توقيع ولي الأمر: ...................</span><span>مدير المدرسة: ' + principalName + '</span></div>' +
    '</div>' +
    '<div class="card-box no-print" style="margin-top: 14px;"><h3>📅 سجل الحضور والغياب للطالب (إجمالي أيام الغياب: <span dir="ltr">' + toEnDigits(absences.length) + '</span>)</h3><div style="margin-top: 8px;">' + attHtml + '</div></div>';
}

// ========================================================
// 3. دوال الواجهة، الدبل كليك للتكبير، زر Esc، وتقسيم الشاشة
// ========================================================
function showStatusBanner(msg, isError) {
  const bar = document.getElementById('db-status-bar');
  if (!bar) return;
  bar.style.display = 'block';
  bar.style.background = isError ? '#fee2e2' : '#fef3c7';
  bar.style.color = isError ? '#991b1b' : '#92400e';
  bar.innerText = msg;
}

function setLayoutMode(mode) {
  currentLayoutMode = mode;
  const rightBox = document.getElementById('right-panel-box');
  const leftBox = document.getElementById('left-panel-box');
  const resizer = document.getElementById('panel-resizer');
  if (!rightBox || !leftBox) return;

  if (mode === 'split') {
    rightBox.style.display = 'block';
    leftBox.style.display = 'block';
    rightBox.style.width = '38%';
    rightBox.style.flex = 'none';
    leftBox.style.flex = '1';
    if (resizer) resizer.style.display = 'flex';
  } else if (mode === 'full-left') {
    rightBox.style.display = 'none';
    if (resizer) resizer.style.display = 'none';
    leftBox.style.display = 'block';
    leftBox.style.width = '100%';
    leftBox.style.flex = '1';
  } else if (mode === 'full-right') {
    leftBox.style.display = 'none';
    if (resizer) resizer.style.display = 'none';
    rightBox.style.display = 'block';
    rightBox.style.width = '100%';
    rightBox.style.flex = '1';
  }
}

function toggleHeaderExpand() {
  setLayoutMode(currentLayoutMode === 'split' ? 'full-left' : 'split');
}

document.addEventListener('keydown', function(e) {
  if (e.key === 'Escape') {
    const reportCard = document.getElementById('official-report-card-container');
    if (currentActiveTab === 'results-tab' && reportCard && reportCard.style.display !== 'none') {
      closeOfficialReportCard();
      return;
    }
    if (currentActiveTab === 'sections-tab') {
      if (selectedAuditSection) { openStageSections(selectedAuditStage); return; }
      if (selectedAuditStage) { showStagesOverview(); return; }
    }
    if (currentLayoutMode !== 'split') { setLayoutMode('split'); return; }
  }
});

function initPanelResizer() {
  const resizer = document.getElementById('panel-resizer');
  const rightBox = document.getElementById('right-panel-box');
  const workspace = document.getElementById('main-workspace');
  if (!resizer || !rightBox || !workspace) return;

  let isDragging = false;
  resizer.addEventListener('mousedown', function(e) {
    isDragging = true;
    resizer.classList.add('active');
    document.body.style.cursor = 'col-resize';
    e.preventDefault();
  });

  document.addEventListener('mousemove', function(e) {
    if (!isDragging) return;
    const rect = workspace.getBoundingClientRect();
    const newRightWidth = rect.right - e.clientX;
    if (newRightWidth >= 240 && newRightWidth <= rect.width - 280) {
      rightBox.style.width = newRightWidth + 'px';
      rightBox.style.flex = 'none';
    }
  });

  document.addEventListener('mouseup', function() {
    if (isDragging) {
      isDragging = false;
      resizer.classList.remove('active');
      document.body.style.cursor = '';
    }
  });
}

function updateContextualExportBar() {
  const titleEl = document.getElementById('export-context-title');
  const noGradesBtn = document.getElementById('btn-print-no-grades');
  if (!titleEl || !noGradesBtn) return;

  const tabMeta = {
    'students-tab': { title: '📄 تصدير وطباعة: سجل البطاقة المدرسية', hasGrades: true },
    'teachers-tab': { title: '📄 تصدير وطباعة: كشف الملاك والمدرسين', hasGrades: false },
    'sections-tab': { title: '📄 تصدير وطباعة: جرد الشعب والمراحل', hasGrades: true },
    'subjects-tab': { title: '📄 تصدير وطباعة: المواد والجدول الأسبوعي', hasGrades: false },
    'teacher-field-tab': { title: '📄 تصدير وطباعة: سجل المدرس المعروض', hasGrades: true },
    'principal-tab': { title: '📄 تصدير وطباعة: سجل تدقيق المدير وحضور الملاك', hasGrades: true },
    'supervisor-tab': { title: '📄 تصدير وطباعة: سجل الزيارات الإشرافية', hasGrades: false },
    'results-tab': { title: '📄 تصدير وطباعة: النتائج النهائية المعتمدة', hasGrades: true },
    'settings-tab': { title: '🛡️ لوحة الضبط وإدارة الصلاحيات', hasGrades: false }
  };

  const info = tabMeta[currentActiveTab] || { title: '📄 تصدير وطباعة', hasGrades: true };
  titleEl.innerText = info.title;
  noGradesBtn.style.display = info.hasGrades ? 'inline-flex' : 'none';
}

function switchTab(tabId, btnElement) {
  currentActiveTab = tabId;
  document.querySelectorAll('.nav-btn').forEach(function(b) { b.classList.remove('active'); });
  if (btnElement) btnElement.classList.add('active');

  document.querySelectorAll('.tab-section').forEach(function(sec) { sec.classList.remove('active'); });
  const rightEl = document.getElementById('right-' + tabId);
  const leftEl = document.getElementById('left-' + tabId);
  if (rightEl) rightEl.classList.add('active');
  if (leftEl) leftEl.classList.add('active');

  updateContextualExportBar();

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
  renderTeacherField();
}

function switchPrincipalSubView(viewName) {
  document.getElementById('principal-subview-grades-audit').style.display = viewName === 'grades-audit' ? 'block' : 'none';
  document.getElementById('principal-subview-staff-attendance').style.display = viewName === 'staff-attendance' ? 'block' : 'none';
  document.getElementById('principal-subview-governance-log').style.display = viewName === 'governance-log' ? 'block' : 'none';
  renderPrincipalDashboard();
}

function switchSupervisorSubView(viewName) {
  document.getElementById('supervisor-subview-visits-log').style.display = viewName === 'visits-log' ? 'block' : 'none';
  document.getElementById('supervisor-subview-teachers-overview').style.display = viewName === 'teachers-overview' ? 'block' : 'none';
  renderSupervisorDashboard();
}

function editSchoolName() {
  const displayEl = document.getElementById('school-name-display');
  const current = displayEl.innerText.replace('🏫 ', '').trim();
  const newName = prompt('أدخل اسم المدرسة الجديد:', current);
  if (!newName || !newName.trim()) return;

  const cleanName = newName.trim();
  displayEl.innerText = '🏫 ' + cleanName;
  const loginTitle = document.getElementById('login-school-title');
  if (loginTitle) loginTitle.innerText = cleanName;
  localStorage.setItem('school_name', cleanName);

  if (supabaseClient) {
    supabaseClient.from('school_settings').upsert({ id: 1, school_name: cleanName }).then(function() {});
  }
}

function editPrincipalName() {
  const current = localStorage.getItem('principal_name') || 'مدير المدرسة';
  const newName = prompt('أدخل اسم مدير المدرسة ليظهر في بطاقات الدرجات:', current);
  if (!newName || !newName.trim()) return;
  localStorage.setItem('principal_name', newName.trim());
  if (currentActiveTab === 'results-tab') renderResultsTab();
}
// ========================================================
// 4. عارض الصور التفاعلي (Lightbox) + استرجاع البيانات السابقة + الحسابات العراقية
// ========================================================
let currentLightboxIndex = 0;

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

document.addEventListener('keydown', function(e) {
  const modal = document.getElementById('gallery-lightbox-modal');
  if (modal && modal.style.display === 'flex') {
    if (e.key === 'Escape') { e.stopImmediatePropagation(); closeGalleryLightbox(); }
    else if (e.key === 'ArrowRight') navigateGalleryLightbox(-1);
    else if (e.key === 'ArrowLeft') navigateGalleryLightbox(1);
  }
});

function toEnDigits(val) {
  if (val === null || val === undefined) return '';
  return String(val).replace(/[٠-٩]/g, function(d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); });
}

function calculateAgeFromBirthYear() {
  const birthInput = document.getElementById('student-birth-year');
  const ageInput = document.getElementById('student-age');
  if (!birthInput || !ageInput) return;

  const yearVal = parseInt(toEnDigits(birthInput.value));
  const currentYear = new Date().getFullYear();
  if (yearVal && yearVal >= 1990 && yearVal <= currentYear) {
    ageInput.value = (currentYear - yearVal) + ' سنة';
  } else {
    ageInput.value = '';
  }
}

function updateDefaultAvatar(type) {
  const genderEl = document.getElementById(type + '-gender');
  const preview = document.getElementById(type + '-photo-preview');
  if (!genderEl || !preview) return;
  if (!preview.dataset.customImage) {
    preview.src = (genderEl.value === 'أنثى') ? AVATAR_GIRL : AVATAR_BOY;
  }
}

function previewImage(input, previewId) {
  if (input.files && input.files[0]) {
    const reader = new FileReader();
    reader.onload = function(e) {
      const img = document.getElementById(previewId);
      img.src = e.target.result;
      img.dataset.customImage = "true";
    };
    reader.readAsDataURL(input.files[0]);
  }
}

function getRubricForSubject(subjectName) {
  const saved = subjectRubrics[subjectName];
  if (saved && saved.length === 3) return saved;
  return JSON.parse(JSON.stringify(DEFAULT_RUBRIC));
}

function customizeSubjectRubric() {
  const subjectName = getActiveSubjectForTeacherField();
  const current = getRubricForSubject(subjectName);
  const updated = [];
  let sumMax = 0;

  alert('تخصيص مفردات النشاط لمادة (' + subjectName + '):\nسيتم سؤالك عن اسم كل خانة من الخانات الثلاث ودرجتها العظمى (يفضل أن يكون مجموعها = 100).');

  for (let i = 0; i < 3; i++) {
    const newLabel = prompt('اسم المفردة رقم (' + (i + 1) + '):', current[i].label);
    if (newLabel === null) return;
    const newMaxStr = prompt('الدرجة العظمى لمفردة (' + (newLabel || current[i].label) + '):', current[i].max);
    if (newMaxStr === null) return;
    const maxVal = parseInt(toEnDigits(newMaxStr)) || 0;
    sumMax += maxVal;
    updated.push({
      key: current[i].key,
      label: newLabel.trim() || current[i].label,
      max: maxVal
    });
  }

  if (sumMax !== 100) {
    if (!confirm('⚠️ تنبيه: مجموع الدرجات العظمى المدخلة هو (' + sumMax + ') وليس (100). هل تريد حفظها على أي حال؟')) {
      return;
    }
  }

  subjectRubrics[subjectName] = updated;
  localStorage.setItem('subject_rubrics', JSON.stringify(subjectRubrics));
  renderTeacherField();
}

function computeIraqiSubjectRecord(rec) {
  const r = rec || {};
  const num = function(v) { return Number(toEnDigits(v)) || 0; };

  const m1_act_sum = num(r.m1_c1) + num(r.m1_ext) + num(r.m1_beh);
  const m1_writ = num(r.m1_writ);
  const m1_final = (m1_act_sum > 0 || m1_writ > 0) ? Math.round((m1_act_sum + m1_writ) / 2) : 0;

  const m2_act_sum = num(r.m2_c1) + num(r.m2_ext) + num(r.m2_beh);
  const m2_writ = num(r.m2_writ);
  const m2_final = (m2_act_sum > 0 || m2_writ > 0) ? Math.round((m2_act_sum + m2_writ) / 2) : 0;

  const term1_avg = (m1_final > 0 || m2_final > 0) ? Math.round((m1_final + m2_final) / 2) : 0;
  const midyear = num(r.midyear);

  const t2_m1_act_sum = num(r.t2_m1_c1) + num(r.t2_m1_ext) + num(r.t2_m1_beh);
  const t2_m1_writ = num(r.t2_m1_writ);
  const t2_m1_final = (t2_m1_act_sum > 0 || t2_m1_writ > 0) ? Math.round((t2_m1_act_sum + t2_m1_writ) / 2) : 0;

  const t2_m2_act_sum = num(r.t2_m2_c1) + num(r.t2_m2_ext) + num(r.t2_m2_beh);
  const t2_m2_writ = num(r.t2_m2_writ);
  const t2_m2_final = (t2_m2_act_sum > 0 || t2_m2_writ > 0) ? Math.round((t2_m2_act_sum + t2_m2_writ) / 2) : 0;

  const term2_avg = (t2_m1_final > 0 || t2_m2_final > 0) ? Math.round((t2_m1_final + t2_m2_final) / 2) : 0;

  const saee_parts = [term1_avg, midyear, term2_avg].filter(function(v) { return v > 0; });
  const saee = saee_parts.length > 0 ? Math.round(saee_parts.reduce(function(a, b) { return a + b; }, 0) / saee_parts.length) : 0;

  const hasFinalExam = r.final_exam !== '' && r.final_exam !== undefined && r.final_exam !== null;
  const final_exam = hasFinalExam ? num(r.final_exam) : 0;
  const total_sum = saee + final_exam;
  const final_grade = hasFinalExam ? Math.round(total_sum / 2) : saee;

  const needs_ikmal = hasFinalExam && final_grade < 50;
  const hasIkmalExam = needs_ikmal && r.ikmal_exam !== '' && r.ikmal_exam !== undefined && r.ikmal_exam !== null;
  const ikmal_exam = hasIkmalExam ? num(r.ikmal_exam) : 0;
  const after_ikmal = hasIkmalExam ? Math.round((saee + ikmal_exam) / 2) : 0;

  const effective_grade = hasIkmalExam ? after_ikmal : final_grade;

  return {
    m1_act_sum, m1_final, m2_act_sum, m2_final, term1_avg, midyear,
    t2_m1_act_sum, t2_m1_final, t2_m2_act_sum, t2_m2_final, term2_avg, saee,
    final_exam, total_sum, final_grade, needs_ikmal, ikmal_exam, after_ikmal, effective_grade
  };
}

function getStudentOverallResult(st) {
  const gradesObj = st.grades || {};
  const entries = Object.entries(gradesObj).filter(function(item) {
    return item[1] !== '' && item[1] !== null && !isNaN(Number(toEnDigits(item[1])));
  });
  if (entries.length === 0) {
    return { total: 0, avg: '0.0', failedSubjects: [], statusText: 'لا توجد درجات', badgeColor: '#64748b' };
  }

  let total = 0;
  let failedSubjects = [];
  entries.forEach(function(item) {
    const num = Number(toEnDigits(item[1]));
    total += num;
    if (num < 50) failedSubjects.push(item[0]);
  });

  const avg = toEnDigits((total / entries.length).toFixed(1));
  if (failedSubjects.length === 0) {
    return { total: Number(toEnDigits(total)), avg, failedSubjects, statusText: 'ناجح (الدور الأول)', badgeColor: '#16a34a' };
  } else if (failedSubjects.length <= 2) {
    return { total: Number(toEnDigits(total)), avg, failedSubjects, statusText: 'مكمل (' + failedSubjects.join('، ') + ')', badgeColor: '#d97706' };
  } else {
    return { total: Number(toEnDigits(total)), avg, failedSubjects, statusText: 'راسب (' + toEnDigits(failedSubjects.length) + ' دروس)', badgeColor: '#dc2626' };
  }
}

// ========================================================
// 5. التهيئة وتحميل البيانات من Supabase + استرجاع البيانات المحلية
// ========================================================
document.addEventListener('DOMContentLoaded', async function() {
  const savedSchool = localStorage.getItem('school_name');
  if (savedSchool) {
    document.getElementById('school-name-display').innerText = '🏫 ' + savedSchool;
    const loginTitle = document.getElementById('login-school-title');
    if (loginTitle) loginTitle.innerText = savedSchool;
  }

  const todayIso = new Date().toISOString().split('T')[0];
  ['tf-attendance-date', 'staff-attendance-date', 'sup-visit-date'].forEach(function(id) {
    const el = document.getElementById(id);
    if (el) el.value = todayIso;
  });

  applyPortalBrandingUI();
  configureIsolatedLoginGate();
  initPanelResizer();
  updateContextualExportBar();
  syncDynamicStagesAndSectionsUI();
  updateDefaultAvatar('student');
  updateDefaultAvatar('teacher');
  renderHolidays();

  try {
    if (window.supabase && SUPABASE_URL.startsWith('http') && SUPABASE_KEY.startsWith('eyJ')) {
      supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
      await refreshAllData();
    } else {
      loadFromLocalFallback();
    }
  } catch (err) {
    showStatusBanner('⚠️ تعذر الاتصال بـ Supabase: ' + err.message, true);
    loadFromLocalFallback();
  }
});

function loadFromLocalFallback() {
  let recoveredStudents = JSON.parse(localStorage.getItem('local_students') || '[]');
  let recoveredTeachers = JSON.parse(localStorage.getItem('local_teachers') || '[]');
  let recoveredSubjects = JSON.parse(localStorage.getItem('local_subjects') || '[]');

  if (recoveredStudents.length === 0) {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.toLowerCase().includes('student')) {
        try {
          const parsed = JSON.parse(localStorage.getItem(k));
          if (Array.isArray(parsed) && parsed.length > 0 && (parsed[0].full_name || parsed[0].name)) {
            recoveredStudents = parsed;
            break;
          }
        } catch (e) {}
      }
    }
  }

  allStudents = recoveredStudents;
  allTeachers = recoveredTeachers;
  allSubjects = recoveredSubjects;
  renderAllViews();
}

function saveToLocalFallback() {
  localStorage.setItem('local_students', JSON.stringify(allStudents));
  localStorage.setItem('local_teachers', JSON.stringify(allTeachers));
  localStorage.setItem('local_subjects', JSON.stringify(allSubjects));
}

async function refreshAllData() {
  if (!supabaseClient) {
    saveToLocalFallback();
    renderAllViews();
    return;
  }

  try {
    const [stRes, tcRes, sbRes] = await Promise.all([
      supabaseClient.from(STUDENTS_TABLE).select('*').order('id', { ascending: false }),
      supabaseClient.from(TEACHERS_TABLE).select('*').order('id', { ascending: false }),
      supabaseClient.from(SUBJECTS_TABLE).select('*').order('id', { ascending: true })
    ]);

    if (stRes.error) {
      showStatusBanner('⚠️ خطأ من قاعدة البيانات: ' + stRes.error.message, true);
    }

    allStudents = (stRes.data || []).map(function(s) {
      return Object.assign({}, s, {
        full_name: s.full_name || s.name || s.student_name || 'بدون اسم',
        reg_number: toEnDigits(s.reg_number || ''),
        stage: s.stage || s.grade_level || schoolStages[0] || 'الأول متوسط',
        section: s.section || s.class_section || schoolSections[0] || 'أ',
        gender: s.gender || 'ذكر',
        birth_year: toEnDigits(s.birth_year || ''),
        status: s.status || 'مستمر بالدراسة',
        behavior: s.behavior || 'لم يُقيّم بعد',
        notes: s.notes || '',
        detailed_grades: s.detailed_grades || {},
        attendance_log: s.attendance_log || {}
      });
    });

    allTeachers = (tcRes.data || []).map(function(t) {
      return Object.assign({}, t, {
        name: t.name || t.teacher_name || 'بدون اسم',
        gender: t.gender || 'ذكر',
        stage_section: t.stage_section || 'غير محدد'
      });
    });

    allSubjects = sbRes.data || [];

    if (allStudents.length === 0) {
      const localBackup = JSON.parse(localStorage.getItem('local_students') || '[]');
      if (localBackup.length > 0) allStudents = localBackup;
    }

    renderAllViews();
  } catch (e) {
    loadFromLocalFallback();
  }
}

function renderAllViews() {
  syncDynamicStagesAndSectionsUI();
  populateDropdowns();
  populateLoginDropdowns();
  renderStudentsTable();
  renderTeachersList();
  renderSubjectsSummary();
  renderTeacherField();
  renderPrincipalDashboard();
  renderSupervisorDashboard();
  renderResultsTab();
  renderSettingsTab();

  if (currentActiveTab === 'sections-tab') {
    if (selectedAuditStage && selectedAuditSection) {
      openSectionStudents(selectedAuditStage, selectedAuditSection);
    } else if (selectedAuditStage) {
      openStageSections(selectedAuditStage);
    } else {
      showStagesOverview();
    }
  }
}

// ========================================================
// 6. إدارة الطلاب + إدارة المراحل والشعب الديناميكية
// ========================================================
async function saveStudent() {
  const id = document.getElementById('student-id').value;
  const preview = document.getElementById('student-photo-preview');
  const payload = {
    full_name: document.getElementById('student-name').value.trim(),
    reg_number: toEnDigits(document.getElementById('student-reg-number').value.trim()),
    gender: document.getElementById('student-gender').value,
    birth_year: toEnDigits(document.getElementById('student-birth-year').value.trim()),
    stage: document.getElementById('student-stage').value,
    section: document.getElementById('student-section').value,
    status: document.getElementById('student-status').value,
    behavior: document.getElementById('student-behavior').value,
    phone_address: toEnDigits(document.getElementById('student-phone').value.trim()),
    notes: document.getElementById('student-notes').value.trim(),
    photo_url: preview.src
  };

  if (!payload.full_name) return alert('يرجى إدخال اسم الطالب');

  if (supabaseClient) {
    if (id) {
      const { error } = await supabaseClient.from(STUDENTS_TABLE).update(payload).eq('id', id);
      if (error) return alert('خطأ في التعديل: ' + error.message);
    } else {
      const { error } = await supabaseClient.from(STUDENTS_TABLE).insert([payload]);
      if (error) return alert('خطأ في الحفظ: ' + error.message);
    }
    await refreshAllData();
  } else {
    if (id) {
      const idx = allStudents.findIndex(function(s) { return s.id == id; });
      if (idx !== -1) allStudents[idx] = Object.assign({}, allStudents[idx], payload);
    } else {
      allStudents.unshift(Object.assign({ id: Date.now() }, payload, { grades: {}, detailed_grades: {}, attendance_log: {} }));
    }
    saveToLocalFallback();
    renderAllViews();
  }

  resetStudentForm();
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
  if (!confirm('⚠️ تحذير هام: هل أنت متأكد من حذف قيد الطالب (' + st.full_name + ') نهائياً؟')) return;

  if (supabaseClient) {
    await supabaseClient.from(STUDENTS_TABLE).delete().eq('id', id);
    await refreshAllData();
  } else {
    allStudents = allStudents.filter(function(s) { return s.id != id; });
    saveToLocalFallback();
    renderAllViews();
  }
}

function renderStudentsTable() {
  const q = toEnDigits(document.getElementById('search-student-input').value.trim());
  const tbody = document.getElementById('students-tbody');
  tbody.innerHTML = '';

  const currentYear = new Date().getFullYear();
  const filtered = allStudents.filter(function(s) { return s.full_name.includes(q) || toEnDigits(s.reg_number || '').includes(q); });
  filtered.forEach(function(st) {
    const hasCustom = st.photo_url && !st.photo_url.startsWith('data:image/svg+xml');
    const avatar = hasCustom ? st.photo_url : (st.gender === 'أنثى' ? AVATAR_GIRL : AVATAR_BOY);
    const gradesSummary = st.grades && Object.keys(st.grades).length > 0
      ? Object.entries(st.grades).map(function(item) { return item[0] + ': ' + toEnDigits(item[1]); }).join(' | ')
      : 'لا توجد درجات';
    const statusBadge = (st.status === 'منقطع' || st.status === 'مفصول')
      ? '<span style="color:#dc2626; font-weight:bold;">' + st.status + '</span>'
      : '<span style="color:#16a34a; font-weight:bold;">' + (st.status || 'مستمر بالدراسة') + '</span>';

    const birthAgeText = st.birth_year
      ? toEnDigits(st.birth_year) + ' (' + toEnDigits(currentYear - parseInt(toEnDigits(st.birth_year))) + ' سنة)'
      : '-';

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
        '<td class="no-print">' +
          '<button type="button" class="btn btn-blue" onclick="editStudentById(' + st.id + ')">تعديل</button> ' +
          '<button type="button" class="btn btn-danger" onclick="deleteStudent(' + st.id + ')">حذف</button>' +
        '</td>' +
      '</tr>';
  });
}

function filterStudentsTable() { renderStudentsTable(); }
// إدارة المراحل والشعب الديناميكية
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
  if (stagesCbBox) {
    stagesCbBox.innerHTML = schoolStages.map(function(st) { return '<label><input type="checkbox" class="stage-cb" value="' + st + '" onchange="toggleSections()"> ' + st + '</label>'; }).join('');
  }
  const sectionsCbBox = document.getElementById('sections-checkboxes-list');
  if (sectionsCbBox) {
    sectionsCbBox.innerHTML = schoolSections.map(function(sec) { return '<label><input type="checkbox" class="section-cb" value="' + sec + '" onchange="syncAllSectionsCheckbox()"> شعبة ' + sec + '</label>'; }).join('');
  }

  const tagsBox = document.getElementById('manage-sections-tags');
  if (tagsBox) {
    tagsBox.innerHTML = schoolSections.map(function(sec, idx) {
      return '<span style="background:#eff6ff; border:1px solid #93c5fd; color:#1e3a8a; padding:4px 8px; border-radius:8px; font-size:12px; display:inline-flex; align-items:center; gap:6px;">' +
        '<strong>شعبة (' + sec + ')</strong>' +
        '<span style="cursor:pointer; color:#0284c7;" onclick="editSectionName(' + idx + ')">✏️</span>' +
        '<span style="cursor:pointer; color:#dc2626; font-weight:bold;" onclick="deleteSectionByIndex(' + idx + ')">×</span>' +
      '</span>';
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
  if (schoolStages.includes(clean)) return alert('يوجد مرحلة بهذا الاسم مسبقاً');

  schoolStages[idx] = clean;
  allStudents.forEach(function(s) { if (s.stage === oldName) s.stage = clean; });
  allSubjects.forEach(function(sub) { if (sub.stage_name === oldName) sub.stage_name = clean; });
  saveToLocalFallback();
  saveStagesAndSectionsToStorage();
  renderAllViews();
}

function deleteStageByIndex(idx, event) {
  if (event) event.stopPropagation();
  const target = schoolStages[idx];
  const count = allStudents.filter(function(s) { return s.stage === target; }).length;
  if (count > 0) return alert('⚠️ لا يمكن حذف مرحلة (' + target + ') لأنها تحتوي على (' + toEnDigits(count) + ') طالب.');
  if (!confirm('هل أنت متأكد من حذف مرحلة (' + target + ')؟')) return;
  schoolStages.splice(idx, 1);
  saveStagesAndSectionsToStorage();
  showStagesOverview();
}

function addNewSection() {
  const input = document.getElementById('new-section-name-input');
  const val = input.value.trim();
  if (!val) return alert('يرجى كتابة رمز أو اسم الشعبة');
  if (schoolSections.includes(val)) return alert('هذه الشعبة موجودة مسبقاً');
  schoolSections.push(val);
  input.value = '';
  saveStagesAndSectionsToStorage();
  renderAllViews();
}

function editSectionName(idx, event) {
  if (event) event.stopPropagation();
  const oldSec = schoolSections[idx];
  const newSec = prompt('تعديل رمز الشعبة:', oldSec);
  if (!newSec || !newSec.trim() || newSec.trim() === oldSec) return;
  const clean = newSec.trim();
  if (schoolSections.includes(clean)) return alert('توجد شعبة بهذا الاسم مسبقاً');
  schoolSections[idx] = clean;
  allStudents.forEach(function(s) { if (s.section === oldSec) s.section = clean; });
  saveToLocalFallback();
  saveStagesAndSectionsToStorage();
  renderAllViews();
}

function deleteSectionByIndex(idx, event) {
  if (event) event.stopPropagation();
  if (schoolSections.length <= 1) return alert('يجب بقاء شعبة واحدة على الأقل');
  const target = schoolSections[idx];
  const count = allStudents.filter(function(s) { return s.section === target; }).length;
  if (count > 0) return alert('⚠️ لا يمكن حذف شعبة (' + target + ') لأن هناك (' + toEnDigits(count) + ') طالب فيها.');
  if (!confirm('هل أنت متأكد من حذف شعبة (' + target + ')؟')) return;
  schoolSections.splice(idx, 1);
  saveStagesAndSectionsToStorage();
  renderAllViews();
}

function showStagesOverview() {
  selectedAuditStage = null;
  selectedAuditSection = null;
  const stagesGrid = document.getElementById('stages-cards-grid');
  const sectionsGrid = document.getElementById('stage-sections-grid');
  const studentsView = document.getElementById('section-students-view');
  const breadcrumb = document.getElementById('sections-breadcrumb');

  stagesGrid.style.display = 'grid';
  sectionsGrid.style.display = 'none';
  studentsView.style.display = 'none';
  breadcrumb.innerHTML = '<span class="stat-badge" style="background:#1e293b;">إجمالي طلاب المدرسة: ' + toEnDigits(allStudents.length) + ' طالب — عدد المراحل: ' + toEnDigits(schoolStages.length) + '</span>';
  stagesGrid.innerHTML = '';

  schoolStages.forEach(function(stg, idx) {
    const stageStudents = allStudents.filter(function(s) { return s.stage === stg; });
    let secLines = '';
    schoolSections.forEach(function(sec) {
      const count = stageStudents.filter(function(s) { return s.section === sec; }).length;
      secLines += '<div style="display:flex; justify-content:space-between; padding:3px 0; border-bottom:1px dashed #e2e8f0; font-size:13px;">' +
        '<span>شعبة (' + sec + '):</span>' +
        '<strong style="color:' + (count > 0 ? '#1d4ed8' : '#94a3b8') + ';">' + toEnDigits(count) + ' طالب</strong>' +
      '</div>';
    });

    stagesGrid.innerHTML +=
      '<div class="card-box" onclick="openStageSections(\'' + stg + '\')" style="cursor:pointer; border:2px solid #cbd5e1; margin-bottom:0;">' +
        '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; gap:4px;">' +
          '<h3 style="color:#1e3a8a; font-size:15px;">🏫 ' + stg + '</h3>' +
          '<div class="no-print" style="display:flex; gap:4px;">' +
            '<button type="button" class="btn btn-warning" style="padding:2px 6px; font-size:11px;" onclick="editStageName(' + idx + ', event)">✏️</button>' +
            '<button type="button" class="btn btn-danger" style="padding:2px 6px; font-size:11px;" onclick="deleteStageByIndex(' + idx + ', event)">🗑️</button>' +
          '</div>' +
        '</div>' +
        '<div style="background:#eff6ff; color:#1d4ed8; padding:4px 8px; border-radius:6px; font-size:12px; font-weight:bold; margin-bottom:8px; text-align:center;">' +
          'الشعب (' + toEnDigits(schoolSections.length) + ') • الإجمالي: ' + toEnDigits(stageStudents.length) + ' طالب' +
        '</div>' +
        secLines +
        '<div style="text-align:center; margin-top:10px; font-size:12px; color:#2563eb; font-weight:bold;">اضغط لفتح شعب المرحلة ⬅️</div>' +
      '</div>';
  });
}

function openStageSections(stageName) {
  selectedAuditStage = stageName;
  selectedAuditSection = null;
  document.getElementById('stages-cards-grid').style.display = 'none';
  const sectionsGrid = document.getElementById('stage-sections-grid');
  sectionsGrid.style.display = 'grid';
  document.getElementById('section-students-view').style.display = 'none';

  const stageStudents = allStudents.filter(function(s) { return s.stage === stageName; });
  document.getElementById('sections-breadcrumb').innerHTML =
    '<span class="stat-badge" style="background:#1e293b;">' + stageName + ' (الإجمالي: ' + toEnDigits(stageStudents.length) + ' طالب)</span>' +
    '<button type="button" class="btn btn-dark" onclick="showStagesOverview()">🔙 العودة لكل المراحل (Esc)</button>';
  sectionsGrid.innerHTML = '';

  schoolSections.forEach(function(sec, idx) {
    const count = stageStudents.filter(function(s) { return s.section === sec; }).length;
    sectionsGrid.innerHTML +=
      '<div class="card-box" onclick="openSectionStudents(\'' + stageName + '\', \'' + sec + '\')" style="cursor:pointer; text-align:center; border:2px solid #93c5fd; margin-bottom:0;">' +
        '<div class="no-print" style="display:flex; justify-content:flex-end; gap:4px; margin-bottom:4px;">' +
          '<button type="button" class="btn btn-warning" style="padding:2px 6px; font-size:11px;" onclick="editSectionName(' + idx + ', event)">✏️</button>' +
          '<button type="button" class="btn btn-danger" style="padding:2px 6px; font-size:11px;" onclick="deleteSectionByIndex(' + idx + ', event)">🗑️</button>' +
        '</div>' +
        '<h2 style="color:#1d4ed8; margin-bottom:8px;">شعبة (' + sec + ')</h2>' +
        '<div style="font-size:22px; font-weight:bold; color:#0f172a; margin-bottom:6px;">' + toEnDigits(count) + ' طالب</div>' +
        '<small style="color:#2563eb; font-weight:bold;">اضغط لعرض الطلاب ونقلهم ⬅️</small>' +
      '</div>';
  });
}

function openSectionStudents(stageName, sectionName) {
  selectedAuditStage = stageName;
  selectedAuditSection = sectionName;
  document.getElementById('stages-cards-grid').style.display = 'none';
  document.getElementById('stage-sections-grid').style.display = 'none';
  document.getElementById('section-students-view').style.display = 'block';

  const list = allStudents.filter(function(s) { return s.stage === stageName && s.section === sectionName; });
  document.getElementById('sections-breadcrumb').innerHTML =
    '<span class="stat-badge" style="background:#1e293b;">' + stageName + ' — شعبة (' + sectionName + ') | العدد: ' + toEnDigits(list.length) + ' طالب</span>' +
    '<div style="display:flex; gap:6px;">' +
      '<button type="button" class="btn btn-blue" onclick="openStageSections(\'' + stageName + '\')">🔙 شعب ' + stageName + ' (Esc)</button>' +
      '<button type="button" class="btn btn-dark" onclick="showStagesOverview()">🏠 كل المراحل</button>' +
    '</div>';
  renderAuditRows(list);
}

function searchInAuditView() {
  const q = document.getElementById('audit-student-name').value.trim();
  if (!q) return showStagesOverview();
  document.getElementById('stages-cards-grid').style.display = 'none';
  document.getElementById('stage-sections-grid').style.display = 'none';
  document.getElementById('section-students-view').style.display = 'block';
  const matches = allStudents.filter(function(s) { return s.full_name.includes(q); });
  document.getElementById('sections-breadcrumb').innerHTML =
    '<span class="stat-badge" style="background:#1e293b;">نتائج البحث: (' + toEnDigits(matches.length) + ') طالب</span>' +
    '<button type="button" class="btn btn-dark" onclick="document.getElementById(\'audit-student-name\').value=\'\'; showStagesOverview()">🔙 إلغاء</button>';
  renderAuditRows(matches);
}

function renderAuditRows(studentsList) {
  const tbody = document.getElementById('audit-tbody');
  tbody.innerHTML = '';
  if (studentsList.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:#64748b;">لا يوجد طلاب مسجلون هنا.</td></tr>';
    return;
  }
  studentsList.forEach(function(st) {
    const gradesText = st.grades && Object.keys(st.grades).length > 0
      ? Object.entries(st.grades).map(function(item) { return '<strong>' + item[0] + ':</strong> ' + toEnDigits(item[1]); }).join(' | ')
      : 'لا توجد درجات';
    const resObj = getStudentOverallResult(st);
    const secOptions = schoolSections.map(function(sec) { return '<option value="' + sec + '" ' + (st.section === sec ? 'disabled' : '') + '>شعبة ' + sec + '</option>'; }).join('');

    tbody.innerHTML +=
      '<tr>' +
        '<td><span class="clickable-name" onclick="editStudentById(' + st.id + ')">' + st.full_name + '</span></td>' +
        '<td>' + st.stage + ' - شعبة ' + st.section + '</td>' +
        '<td class="grade-col">' + gradesText + '</td>' +
        '<td class="grade-col"><span style="color:' + resObj.badgeColor + '; font-weight:bold;">' + resObj.statusText + ' (' + toEnDigits(resObj.avg) + '%)</span></td>' +
        '<td>' + (st.status || 'مستمر بالدراسة') + ' <br><small style="color:#475569;">السلوك: ' + (st.behavior || 'لم يُقيّم') + '</small></td>' +
        '<td class="no-print">' +
          '<select onchange="transferStudentSection(' + st.id + ', this.value)" style="padding:4px 6px; font-size:12px;">' +
            '<option value="">نقل إلى شعبة...</option>' + secOptions +
          '</select>' +
        '</td>' +
      '</tr>';
  });
}

async function transferStudentSection(studentId, newSection) {
  if (!newSection) return;
  const st = allStudents.find(function(s) { return s.id == studentId; });
  if (!st) return;
  if (!confirm('هل تريد نقل الطالب (' + st.full_name + ') إلى شعبة (' + newSection + ')؟')) {
    renderAllViews();
    return;
  }
  st.section = newSection;
  if (supabaseClient) {
    await supabaseClient.from(STUDENTS_TABLE).update({ section: newSection }).eq('id', studentId);
    await refreshAllData();
  } else {
    saveToLocalFallback();
    renderAllViews();
  }
}

// ========================================================
// 7. إدارة الملاك والمدرسين
// ========================================================
function toggleAllStages(masterCb) {
  document.querySelectorAll('.stage-cb').forEach(function(cb) { cb.checked = masterCb.checked; });
  toggleSections();
}

function toggleAllSections(masterCb) {
  document.querySelectorAll('.section-cb').forEach(function(cb) { cb.checked = masterCb.checked; });
}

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

  const container = document.getElementById('sections-container');
  container.style.display = checked.length > 0 ? 'block' : 'none';
  if (checked.length === 0) {
    document.querySelectorAll('.section-cb').forEach(function(c) { c.checked = false; });
    const allSecMaster = document.getElementById('select-all-sections');
    if (allSecMaster) allSecMaster.checked = false;
  }
}

function getSelectedStagesAndSections() {
  const allStageCbs = Array.from(document.querySelectorAll('.stage-cb'));
  const allSecCbs = Array.from(document.querySelectorAll('.section-cb'));
  const stages = allStageCbs.filter(function(c) { return c.checked; }).map(function(c) { return c.value; });
  const sections = allSecCbs.filter(function(c) { return c.checked; }).map(function(c) { return c.value; });

  if (stages.length === 0) return 'غير محدد';
  const stageText = (stages.length === allStageCbs.length) ? 'جميع المراحل' : stages.join('، ');
  let secText = '';
  if (sections.length > 0) {
    secText = (sections.length === allSecCbs.length) ? ' / شعبة (جميع الشعب)' : ' / شعبة (' + sections.join('، ') + ')';
  }
  return stageText + secText;
}

function setCheckboxesFromSavedText(text) {
  document.querySelectorAll('.stage-cb, .section-cb').forEach(function(c) { c.checked = false; });
  const allStagesMaster = document.getElementById('select-all-stages');
  const allSecMaster = document.getElementById('select-all-sections');
  if (allStagesMaster) allStagesMaster.checked = false;
  if (allSecMaster) allSecMaster.checked = false;

  if (!text || text === 'غير محدد') return toggleSections();

  const parts = text.split(' / شعبة ');
  const stagesPart = parts[0];
  const secPart = parts[1];

  if (stagesPart && stagesPart.includes('جميع المراحل')) {
    document.querySelectorAll('.stage-cb').forEach(function(c) { c.checked = true; });
  } else {
    const savedStages = (stagesPart || '').split('، ').map(function(s) { return s.trim(); });
    document.querySelectorAll('.stage-cb').forEach(function(c) { if (savedStages.includes(c.value)) c.checked = true; });
  }

  toggleSections();

  if (secPart && secPart.includes('جميع الشعب')) {
    document.querySelectorAll('.section-cb').forEach(function(c) { c.checked = true; });
  } else {
    const savedSecs = (secPart || '').replace(/[()]/g, '').split('، ').map(function(s) { return s.trim(); });
    document.querySelectorAll('.section-cb').forEach(function(c) { if (savedSecs.includes(c.value)) c.checked = true; });
  }
  syncAllSectionsCheckbox();
}

async function saveTeacher() {
  const id = document.getElementById('teacher-id').value;
  const preview = document.getElementById('teacher-photo-preview');
  const usernameVal = document.getElementById('teacher-user').value.trim() || ('user_' + Date.now());
  const passVal = document.getElementById('teacher-password') ? document.getElementById('teacher-password').value.trim() : '1111';

  const payload = {
    name: document.getElementById('teacher-name').value.trim(),
    gender: document.getElementById('teacher-gender').value,
    specialty: document.getElementById('teacher-specialty').value.trim(),
    subject: document.getElementById('teacher-subject').value.trim(),
    lessons_count: parseInt(toEnDigits(document.getElementById('teacher-lessons').value)) || 0,
    degree: document.getElementById('teacher-degree').value.trim(),
    username: usernameVal,
    stage_section: getSelectedStagesAndSections(),
    photo_url: preview.src
  };

  if (!payload.name) return alert('يرجى إدخال اسم المدرس');

  const teacherPasswords = JSON.parse(localStorage.getItem('teacher_passwords') || '{}');
  teacherPasswords[usernameVal] = passVal || '1111';
  localStorage.setItem('teacher_passwords', JSON.stringify(teacherPasswords));

  if (supabaseClient) {
    if (id) {
      const { error } = await supabaseClient.from(TEACHERS_TABLE).update(payload).eq('id', id);
      if (error) return alert('خطأ في التعديل: ' + error.message);
    } else {
      const { error } = await supabaseClient.from(TEACHERS_TABLE).insert([payload]);
      if (error) return alert('خطأ في الحفظ: ' + error.message);
    }
    await refreshAllData();
  } else {
    if (id) {
      const idx = allTeachers.findIndex(function(t) { return t.id == id; });
      if (idx !== -1) allTeachers[idx] = Object.assign({}, allTeachers[idx], payload);
    } else {
      allTeachers.unshift(Object.assign({ id: Date.now() }, payload));
    }
    saveToLocalFallback();
    renderAllViews();
  }

  resetTeacherForm();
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
  if (document.getElementById('teacher-password')) {
    document.getElementById('teacher-password').value = teacherPasswords[t.username] || '1111';
  }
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
  document.getElementById('teacher-lessons').value = '0';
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
  if (!t) return;
  if (!confirm('⚠️ تحذير هام: هل أنت متأكد من حذف قيد المدرس (' + t.name + ')؟')) return;

  if (supabaseClient) {
    await supabaseClient.from(TEACHERS_TABLE).delete().eq('id', id);
    await refreshAllData();
  } else {
    allTeachers = allTeachers.filter(function(x) { return x.id != id; });
    saveToLocalFallback();
    renderAllViews();
  }
}

function renderTeachersList() {
  const q = document.getElementById('search-teacher-input').value.trim();
  const container = document.getElementById('teachers-cards-container');
  container.innerHTML = '';

  const isSupervisorOnly = currentSession.role === 'supervisor';
  const filtered = allTeachers.filter(function(t) {
    const matchQ = t.name.includes(q) || (t.subject || '').includes(q);
    if (!matchQ) return false;
    if (isSupervisorOnly && currentSession.subjectFilter) {
      return (t.subject || '').includes(currentSession.subjectFilter);
    }
    return true;
  });

  filtered.forEach(function(t) {
    const hasCustom = t.photo_url && !t.photo_url.startsWith('data:image/svg+xml');
    const avatar = hasCustom ? t.photo_url : (t.gender === 'أنثى' ? AVATAR_GIRL : AVATAR_BOY);
    const actionsHtml = isSupervisorOnly ? '' :
      '<div style="display:flex; gap:6px; margin-top:auto;">' +
        '<button type="button" class="btn btn-blue" style="flex:1; justify-content:center;" onclick="editTeacher(' + t.id + ')">تعديل</button>' +
        '<button type="button" class="btn btn-danger" style="flex:1; justify-content:center;" onclick="deleteTeacher(' + t.id + ')">حذف</button>' +
      '</div>';

    container.innerHTML +=
      '<div class="teacher-card">' +
        '<div style="display:flex; align-items:center; gap:10px;">' +
          '<img src="' + avatar + '" style="width:55px; height:55px; border-radius:8px; object-fit:cover;">' +
          '<div><h4>' + t.name + '</h4><small style="color:#64748b;">' + (t.degree || '') + '</small></div>' +
        '</div>' +
        '<p style="font-size:13px;"><strong>الاختصاص:</strong> ' + (t.specialty || '-') + '</p>' +
        '<p style="font-size:13px;"><strong>المادة:</strong> ' + (t.subject || '-') + '</p>' +
        '<p style="font-size:13px;"><strong>الحصص:</strong> ' + toEnDigits(t.lessons_count) + ' حصة</p>' +
        '<p style="font-size:13px; color:#1d4ed8;"><strong>المراحل والشعب:</strong> ' + t.stage_section + '</p>' +
        actionsHtml +
      '</div>';
  });
}

function filterTeachersList() { renderTeachersList(); }
// ========================================================
// 12 & 13. النتائج المعتمدة + الضبط والصلاحيات + التصدير والطباعة
// ========================================================
function renderResultsTab() {
  const nameFilter = document.getElementById('res-search-name') ? toEnDigits(document.getElementById('res-search-name').value.trim()) : '';
  const stageFilter = document.getElementById('res-stage-filter') ? document.getElementById('res-stage-filter').value : 'all';
  const sectionFilter = document.getElementById('res-section-filter') ? document.getElementById('res-section-filter').value : 'all';
  const statusFilter = document.getElementById('res-status-filter') ? document.getElementById('res-status-filter').value : 'all';

  const noticeEl = document.getElementById('results-certification-notice');
  if (noticeEl) {
    const certifiedSubs = Object.keys(gradeGovernance).filter(function(k) { return gradeGovernance[k] && gradeGovernance[k].certifiedByPrincipal; });
    noticeEl.innerText = certifiedSubs.length > 0
      ? '✅ المواد المرحّلة والمصادق عليها رسمياً من المدير: (' + certifiedSubs.join('، ') + ')'
      : 'ℹ️ ملاحظة: لعرض النتائج النهائية المعتمدة رسمياً، يرجى مصادقة المدير وترحيل المواد من (نافذة المدير).';
  }

  const tbody = document.getElementById('final-results-tbody');
  const summaryBox = document.getElementById('results-summary-content');
  if (!tbody || !summaryBox) return;

  let passedCount = 0;
  let ikmalCount = 0;
  let failedCount = 0;

  const filtered = allStudents.filter(function(st) {
    const matchName = !nameFilter || st.full_name.includes(nameFilter) || toEnDigits(st.reg_number || '').includes(nameFilter);
    const matchStage = stageFilter === 'all' || st.stage === stageFilter;
    const matchSec = sectionFilter === 'all' || st.section === sectionFilter;
    if (!matchName || !matchStage || !matchSec) return false;

    const res = getStudentOverallResult(st);
    if (res.statusText.startsWith('ناجح')) passedCount++;
    else if (res.statusText.startsWith('مكمل')) ikmalCount++;
    else if (res.statusText.startsWith('راسب')) failedCount++;

    if (statusFilter === 'ناجح') return res.statusText.startsWith('ناجح');
    if (statusFilter === 'مكمل') return res.statusText.startsWith('مكمل');
    if (statusFilter === 'راسب') return res.statusText.startsWith('راسب');
    return true;
  });

  const totalEvaluated = passedCount + ikmalCount + failedCount;
  const passRate = totalEvaluated > 0 ? toEnDigits(((passedCount / totalEvaluated) * 100).toFixed(1)) : '0.0';

  summaryBox.innerHTML =
    '<div style="display:flex; justify-content:space-between; padding:4px 0; border-bottom:1px solid #cbd5e1;"><span>إجمالي الطلاب:</span><strong dir="ltr">' + toEnDigits(filtered.length) + '</strong></div>' +
    '<div style="display:flex; justify-content:space-between; padding:4px 0; border-bottom:1px solid #cbd5e1; color:#16a34a;"><span>✅ الناجحون (الدور الأول):</span><strong dir="ltr">' + toEnDigits(passedCount) + '</strong></div>' +
    '<div style="display:flex; justify-content:space-between; padding:4px 0; border-bottom:1px solid #cbd5e1; color:#d97706;"><span>⚠️ المكملون:</span><strong dir="ltr">' + toEnDigits(ikmalCount) + '</strong></div>' +
    '<div style="display:flex; justify-content:space-between; padding:4px 0; border-bottom:1px solid #cbd5e1; color:#dc2626;"><span>❌ الراسبون:</span><strong dir="ltr">' + toEnDigits(failedCount) + '</strong></div>' +
    '<div style="display:flex; justify-content:space-between; padding:6px 0; font-size:15px; color:#1e3a8a;"><span>📈 نسبة النجاح العامة:</span><strong dir="ltr">' + passRate + '%</strong></div>';

  tbody.innerHTML = filtered.map(function(st) {
    const res = getStudentOverallResult(st);
    return '<tr>' +
      '<td dir="ltr" style="text-align:right;"><strong>' + (toEnDigits(st.reg_number) || '-') + '</strong></td>' +
      '<td><strong>' + st.full_name + '</strong></td>' +
      '<td>' + st.stage + ' - شعبة (' + st.section + ')</td>' +
      '<td class="grade-col" dir="ltr" style="text-align:right;"><strong>' + toEnDigits(res.total) + '</strong></td>' +
      '<td class="grade-col" dir="ltr" style="text-align:right;"><strong>' + toEnDigits(res.avg) + '%</strong></td>' +
      '<td><span style="color:' + res.badgeColor + '; font-weight:bold;">' + res.statusText + '</span></td>' +
      '<td class="no-print"><button type="button" class="btn btn-primary" onclick="openOfficialReportCard(' + st.id + ')">🪪 عرض وطباعة البطاقة الرسمية</button></td>' +
    '</tr>';
  }).join('');
}

function openOfficialReportCard(studentId) {
  const st = allStudents.find(function(s) { return s.id == studentId; });
  if (!st) return;

  const schoolName = (document.getElementById('school-name-display').innerText || '').replace('🏫 ', '').trim();
  const principalName = localStorage.getItem('principal_name') || 'مدير المدرسة';
  const currentYear = new Date().getFullYear();

  const stageSubjectNames = allSubjects.filter(function(s) { return s.stage_name === st.stage; }).map(function(s) { return s.subject_name; });
  const allDisplaySubjects = Array.from(new Set([...stageSubjectNames, ...Object.keys(st.detailed_grades || {}), ...Object.keys(st.grades || {})]));
  if (allDisplaySubjects.length === 0) {
    allDisplaySubjects.push('التربية الإسلامية', 'اللغة العربية', 'اللغة الإنكليزية', 'الاجتماعيات', 'الرياضيات', 'الأحياء', 'الكيمياء', 'الفيزياء', 'الحاسوب');
  }

  let rowsHtml = '';
  let grandTotal = 0;
  let failedD1 = [];
  let failedD2 = [];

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

    rowsHtml += '<tr>' +
      '<td style="font-weight:bold; background:#fef9c3;">' + subName + '</td>' +
      '<td dir="ltr">' + (calc.term1_avg ? toEnDigits(calc.term1_avg) : '-') + '</td>' +
      '<td dir="ltr">' + (calc.midyear ? toEnDigits(calc.midyear) : '-') + '</td>' +
      '<td dir="ltr">' + (calc.term2_avg ? toEnDigits(calc.term2_avg) : '-') + '</td>' +
      '<td dir="ltr" style="font-weight:bold;">' + (calc.saee ? toEnDigits(calc.saee) : '-') + '</td>' +
      '<td dir="ltr">' + (calc.final_exam ? toEnDigits(calc.final_exam) : '-') + '</td>' +
      '<td dir="ltr" style="font-weight:bold; color:#1d4ed8;">' + (finalD1 ? toEnDigits(finalD1) : '-') + '</td>' +
      '<td dir="ltr">' + (calc.needs_ikmal ? (calc.ikmal_exam ? toEnDigits(calc.ikmal_exam) : '-') : '-') + '</td>' +
      '<td dir="ltr" style="font-weight:bold; color:#15803d;">' + (afterIkmal ? toEnDigits(afterIkmal) : '-') + '</td>' +
    '</tr>';
  });

  const isPassedD1 = failedD1.length === 0;
  const d1ResultText = isPassedD1 ? 'ناجح (الدور الأول)' : (failedD1.length <= 2 ? 'مكمل بـ (' + failedD1.join('، ') + ')' : 'راسب');
  const d2ResultText = failedD2.length === 0 ? 'ناجح (الدور الثاني)' : 'راسب';
  const resultSummaryHtml = isPassedD1
    ? '<div style="margin-top:14px; border:1px solid #1e3a8a; padding:10px; border-radius:6px; background:#ffffff; text-align:center;"><strong>النتيجة النهائية:</strong> <span style="color:#16a34a; font-weight:bold; font-size:15px;">' + d1ResultText + '</span></div>'
    : '<div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px; margin-top:14px; border:1px solid #1e3a8a; padding:10px; border-radius:6px; background:#ffffff;">' +
        '<div><strong>نتيجة الدور الأول:</strong> <span style="color:#d97706; font-weight:bold;">' + d1ResultText + '</span></div>' +
        '<div><strong>نتيجة الدور الثاني:</strong> <span style="color:#15803d; font-weight:bold;">' + d2ResultText + '</span></div>' +
      '</div>';

  const container = document.getElementById('official-report-card-container');
  document.getElementById('results-list-wrapper').style.display = 'none';
  container.style.display = 'block';
  container.innerHTML =
    '<div class="no-print" style="margin-bottom:10px; display:flex; gap:8px;">' +
      '<button type="button" class="btn btn-dark" onclick="closeOfficialReportCard()">🔙 العودة (Esc)</button>' +
      '<button type="button" class="btn btn-primary" onclick="window.print()">🖨️ طباعة</button>' +
    '</div>' +
    '<div class="iraqi-card">' +
      '<div style="text-align:center; background:#1e3a8a; color:white; padding:8px; border-radius:6px; margin-bottom:12px;">' +
        '<h2 style="margin:0;">بطاقة الدرجات النهائية للعام الدراسي (' + toEnDigits(currentYear - 1) + ' - ' + toEnDigits(currentYear) + ')</h2>' +
      '</div>' +
      '<div class="iraqi-card-header">' +
        '<div>' +
          '<p style="margin:4px 0;"><strong>اسم الطالب:</strong> ' + st.full_name + '</p>' +
          '<p style="margin:4px 0;"><strong>صفه وشعبته:</strong> ' + st.stage + ' — شعبة (' + st.section + ')</p>' +
          '<p style="margin:4px 0;"><strong>رقم القيد:</strong> <span dir="ltr">' + (toEnDigits(st.reg_number) || '-') + '</span></p>' +
        '</div>' +
        '<div style="text-align:center;"><div style="font-size:28px;">🇮🇶</div><strong style="color:#1e3a8a;">وزارة التربية العراقية</strong></div>' +
        '<div style="text-align:left;"><p style="margin:4px 0;"><strong>إدارة المدرسة:</strong></p><p style="margin:4px 0; color:#1e3a8a; font-weight:bold;">' + schoolName + '</p></div>' +
      '</div>' +
      '<table class="iraqi-table" style="width:100%;">' +
        '<thead><tr><th>الدروس</th><th>معدل ف1</th><th>نصف السنة</th><th>معدل ف2</th><th>السعي السنوي</th><th>أخير السنة</th><th>الدرجة النهائية</th><th>الإكمال</th><th>بعد الإكمال</th></tr></thead>' +
        '<tbody>' + rowsHtml + '<tr style="background:#fef08a; font-weight:bold;"><td>المجموع الكلي</td><td colspan="8" dir="ltr" style="font-size:16px; color:#1e3a8a;">' + toEnDigits(grandTotal) + '</td></tr></tbody>' +
      '</table>' +
      resultSummaryHtml +
      '<div style="display:flex; justify-content:space-between; margin-top:24px; padding-top:10px; font-weight:bold;">' +
        '<span>توقيع ولي الأمر (ف1): ...................</span>' +
        '<span>توقيع ولي الأمر (نصف السنة): ...................</span>' +
        '<span>مدير المدرسة: ' + principalName + '</span>' +
      '</div>' +
    '</div>';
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
      const previewEl = document.getElementById('preview-set-img-' + slotNum);
      if (previewEl) previewEl.src = e.target.result;
    };
    reader.readAsDataURL(input.files[0]);
  }
}

function renderSettingsTab() {
  const setVal = function(id, val) {
    const el = document.getElementById(id);
    if (el) el.value = val || '';
  };

  setVal('set-admin-user', authCredentials.adminUser);
  setVal('set-admin-pass', authCredentials.adminPass);
  setVal('set-principal-user', authCredentials.principalUser);
  setVal('set-principal-pass', authCredentials.principalPass);
  setVal('set-supervisor-user', authCredentials.supervisorUser);
  setVal('set-supervisor-pass', authCredentials.supervisorPass);
  setVal('set-ad-title', portalBranding.adTitle);
  setVal('set-ad-text', portalBranding.adText);

  ['1', '2', '3'].forEach(function(num) {
    const prev = document.getElementById('preview-set-img-' + num);
    if (prev) prev.src = portalBranding['img' + num] || '';
  });

  const linksTbody = document.getElementById('portal-links-tbody');
  if (linksTbody) {
    const baseUrl = window.location.origin + window.location.pathname;
    const portals = [
      { name: '🏫 بوابة المدرسة (المدير والمدرسين)', desc: 'الواجهة العامة للكادر التدريسي ومدير المدرسة فقط', url: baseUrl },
      { name: '👨‍👩‍👦 بوابة أولياء الأمور والطلاب', desc: 'واجهة معزولة لعرض الدرجات والحضور فقط بدون ملاحظات داخلية', url: baseUrl + '?portal=parent' },
      { name: '📋 بوابة الإشراف التربوي', desc: 'واجهة خاصة بالمشرف الإداري ومشرفي المواد', url: baseUrl + '?portal=supervisor' },
      { name: '🛡️ بوابة الآدمن السرية (مخفية)', desc: 'لا تظهر لأي مستخدم عام — مخصصة للآدمن فقط', url: baseUrl + '?portal=admin' }
    ];
    linksTbody.innerHTML = portals.map(function(p) {
      return '<tr>' +
        '<td><strong>' + p.name + '</strong></td>' +
        '<td style="font-size:12px; color:#475569;">' + p.desc + '</td>' +
        '<td dir="ltr" style="font-size:12px; color:#1d4ed8;">' + p.url + '</td>' +
        '<td><button type="button" class="btn btn-blue" onclick="copyPortalUrl(\'' + p.url + '\')">📋 نسخ الرابط</button></td>' +
      '</tr>';
    }).join('');
  }

  const permTbody = document.getElementById('role-permissions-tbody');
  if (permTbody) {
    const tabsList = ['students-tab', 'teachers-tab', 'sections-tab', 'subjects-tab', 'teacher-field-tab', 'principal-tab', 'supervisor-tab', 'results-tab'];
    const roles = [
      { key: 'principal', label: '👔 مدير المدرسة' },
      { key: 'supervisor', label: '📋 المشرف التربوي' },
      { key: 'teacher', label: '👨‍🏫 المدرس' }
    ];
    permTbody.innerHTML = roles.map(function(r) {
      const allowed = rolePermissions[r.key] || [];
      const cells = tabsList.map(function(t) {
        return '<td><input type="checkbox" class="perm-cb" data-role="' + r.key + '" data-tab="' + t + '" ' + (allowed.includes(t) ? 'checked' : '') + '></td>';
      }).join('');
      return '<tr><td><strong>' + r.label + '</strong></td>' + cells + '</tr>';
    }).join('');
  }

  const tpTbody = document.getElementById('teachers-passwords-tbody');
  if (tpTbody) {
    const teacherPasswords = JSON.parse(localStorage.getItem('teacher_passwords') || '{}');
    tpTbody.innerHTML = allTeachers.map(function(t) {
      const curPass = teacherPasswords[t.username] || '1111';
      return '<tr>' +
        '<td><strong>' + t.name + '</strong></td>' +
        '<td>' + (t.subject || '-') + '</td>' +
        '<td dir="ltr">' + t.username + '</td>' +
        '<td><input type="text" dir="ltr" value="' + curPass + '" style="width:120px;" onchange="updateSingleTeacherPassword(\'' + t.username + '\', this.value)"></td>' +
      '</tr>';
    }).join('');
  }
}

function copyPortalUrl(url) {
  navigator.clipboard.writeText(url).then(function() {
    alert('✅ تم نسخ الرابط بنجاح!');
  }).catch(function() {
    prompt('انسخ الرابط:', url);
  });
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
  alert('✅ تم حفظ بيانات الدخول الجديدة بنجاح.');
}

function savePermissionsMatrix() {
  const updated = { principal: [], supervisor: [], teacher: [] };
  document.querySelectorAll('.perm-cb:checked').forEach(function(cb) {
    updated[cb.dataset.role].push(cb.dataset.tab);
  });
  rolePermissions = updated;
  localStorage.setItem('role_permissions', JSON.stringify(rolePermissions));
  alert('✅ تم حفظ مصفوفة الصلاحيات بنجاح.');
}

function updateSingleTeacherPassword(username, newPass) {
  const teacherPasswords = JSON.parse(localStorage.getItem('teacher_passwords') || '{}');
  teacherPasswords[username] = newPass.trim() || '1111';
  localStorage.setItem('teacher_passwords', JSON.stringify(teacherPasswords));
}

function savePortalBrandingSettings() {
  portalBranding.adTitle = document.getElementById('set-ad-title').value.trim() || portalBranding.adTitle;
  portalBranding.adText = document.getElementById('set-ad-text').value.trim() || portalBranding.adText;
  localStorage.setItem('portal_branding', JSON.stringify(portalBranding));
  applyPortalBrandingUI();
  alert('🎨 تم تحديث صور المدرسة ولوحة الإعلانات بنجاح.');
}

function getActiveTableElement() {
  if (currentActiveTab === 'students-tab') return document.getElementById('students-table');
  if (currentActiveTab === 'sections-tab') {
    const secView = document.getElementById('section-students-view');
    if (secView && secView.style.display !== 'none') return document.getElementById('audit-table');
    return document.getElementById('left-sections-tab');
  }
  if (currentActiveTab === 'subjects-tab') {
    const visibleSub = Array.from(document.querySelectorAll('.subject-subview')).find(function(el) { return el.style.display !== 'none'; });
    return visibleSub ? (visibleSub.querySelector('table') || visibleSub) : document.getElementById('subjects-summary-table');
  }
  if (currentActiveTab === 'teacher-field-tab') {
    const visibleTf = Array.from(document.querySelectorAll('.tf-subview')).find(function(el) { return el.style.display !== 'none'; });
    return visibleTf ? (visibleTf.querySelector('table') || visibleTf) : document.getElementById('tf-gradebook-container');
  }
  if (currentActiveTab === 'principal-tab') return document.getElementById('principal-grades-audit-table');
  if (currentActiveTab === 'supervisor-tab') return document.getElementById('supervisor-visits-table');
  if (currentActiveTab === 'results-tab') {
    const cardContainer = document.getElementById('official-report-card-container');
    if (cardContainer && cardContainer.style.display !== 'none') return cardContainer;
    return document.getElementById('final-results-table');
  }
  return document.getElementById('teachers-cards-container');
}

function exportCurrentTable(format) {
  const element = getActiveTableElement();
  if (!element) return;
  const baseName = 'كشف_المدرسة_' + new Date().toISOString().split('T')[0];

  if (format === 'excel') {
    if (!window.XLSX) return alert('مكتبة Excel قيد التحميل');
    const wb = XLSX.utils.table_to_book(element, { sheet: 'النتائج' });
    XLSX.writeFile(wb, baseName + '.xlsx');
  } else if (format === 'word') {
    const htmlContent = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" dir="rtl"><head><meta charset="utf-8"></head><body>' + element.outerHTML + '</body></html>';
    const blob = new Blob(['\ufeff', htmlContent], { type: 'application/msword' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = baseName + '.doc';
    link.click();
  } else if (format === 'pdf') {
    if (!window.html2pdf) return alert('مكتبة PDF قيد التحميل');
    html2pdf().set({
      margin: 8,
      filename: baseName + '.pdf',
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2 },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' }
    }).from(element).save();
  }
}

function printTable(includeGrades) {
  if (includeGrades) document.body.classList.remove('hide-grades-print');
  else document.body.classList.add('hide-grades-print');
  window.print();
}
